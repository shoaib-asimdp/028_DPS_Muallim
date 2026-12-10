"""Progress entries (MU-053): record, scoped reads, edit, void, summary. Never commits.

Every lookup goes through the student first (``get_accessible_student``), and an entry is
always fetched by its id **and** the student's id (PC3). Voided entries are hidden from
parents and students and from the Muallim's default listings.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models import (
    Book,
    LessonType,
    ProgressEntry,
    QuranSurah,
    Student,
    StudentStatus,
    Subject,
    User,
    UserRole,
)
from app.models.progress import MUSHAF_PAGES
from app.schemas.progress import PORTION_FIELDS
from app.services import notifications
from app.services.audit import record_audit


class ProgressNotFoundError(Exception):
    """No such entry for this student, or one the user may not see."""


class ProgressRuleError(Exception):
    """The entry breaks a rule; ``problems`` lists (field, issue) pairs."""

    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(issue for _, issue in problems))
        self.problems = problems


class AlreadyVoidedError(Exception):
    """The entry was voided already."""


@dataclass(frozen=True)
class ProgressPageResult:
    items: list[ProgressEntry]
    total: int


@dataclass(frozen=True)
class SubjectSummary:
    subject: Subject
    latest: ProgressEntry
    entries_last_30_days: int
    average_rating_last_30_days: float | None


def check_portion(db: Session, portion: dict[str, Any], *, required: bool = True) -> dict[str, Any]:
    """Validate and normalise a portion (V4, D11). Returns it with ``surah_to`` filled in.
    With ``required=False`` (a mistake's location) an empty portion is fine.

    Rules: at least one part; ayahs need their surah; the range is ordered; ayahs fit in
    their surah; pages are ordered (1-604 is checked by the schema).
    """
    p: dict[str, Any] = {field: portion.get(field) for field in PORTION_FIELDS}
    problems: list[tuple[str, str]] = []
    if p["surah_from"] is not None and p["surah_to"] is None:
        p["surah_to"] = p["surah_from"]
    if p["surah_from"] is None:
        for field in ("surah_to", "ayah_from", "ayah_to"):
            if p[field] is not None:
                problems.append((field, "Choose the starting surah first."))
    else:
        if p["ayah_to"] is not None and p["ayah_from"] is None:
            problems.append(("ayah_from", "Give the first ayah too."))
        if p["surah_to"] < p["surah_from"]:
            problems.append(("surah_to", "The last surah cannot come before the first."))
        counts = dict(
            db.execute(
                select(QuranSurah.id, QuranSurah.ayah_count).where(
                    QuranSurah.id.in_({p["surah_from"], p["surah_to"]})
                )
            ).all()
        )
        for surah, ayah in (("surah_from", "ayah_from"), ("surah_to", "ayah_to")):
            limit = counts.get(p[surah])
            if p[ayah] is not None and limit is not None and p[ayah] > limit:
                problems.append((ayah, f"Surah {p[surah]} has {limit} ayahs."))
        if (
            p["surah_from"] == p["surah_to"]
            and p["ayah_from"] is not None
            and p["ayah_to"] is not None
            and p["ayah_to"] < p["ayah_from"]
        ):
            problems.append(("ayah_to", "The last ayah cannot come before the first."))
    if p["page_to"] is not None:
        if p["page_from"] is None:
            problems.append(("page_from", "Give the first page too."))
        elif p["page_to"] < p["page_from"]:
            problems.append(("page_to", "The last page cannot come before the first."))
    if required and all(
        p[field] is None for field in ("surah_from", "page_from", "book_lesson", "portion_text")
    ):
        problems.append(
            ("portion", "Give the portion: ayahs, pages, a lesson number or a description.")
        )
    if problems:
        raise ProgressRuleError(problems)
    return p


def check_book(
    db: Session,
    book_id: uuid.UUID | None,
    portion: dict[str, Any],
    *,
    keep: uuid.UUID | None = None,
) -> uuid.UUID | None:
    """The lesson's book (MU-070): pages must be within it; without one, within the Quran's
    604. A book must not be archived, unless the lesson already had it (``keep``)."""
    pages = [portion.get("page_from"), portion.get("page_to")]
    if book_id is None:
        if any(page is not None and page > MUSHAF_PAGES for page in pages):
            raise ProgressRuleError(
                [("page_from", f"The Quran has {MUSHAF_PAGES} pages; choose the book for others.")]
            )
        return None
    book = db.get(Book, book_id)
    if book is None or (book.archived_at is not None and book_id != keep):
        raise ProgressRuleError([("book_id", "Choose a book that is in use.")])
    if portion.get("page_from") is None:
        raise ProgressRuleError([("page_from", "Give the pages in the book.")])
    for field, page in zip(("page_from", "page_to"), pages, strict=True):
        if page is not None and page > book.page_count:
            raise ProgressRuleError([(field, f"{book.title} has {book.page_count} pages.")])
    return book_id


def _check_subject(db: Session, subject_id: uuid.UUID) -> None:
    subject = db.get(Subject, subject_id)
    if subject is None or not subject.is_active:
        raise ProgressRuleError([("subject_id", "Choose an active subject.")])


def _check_date(entry_date: date) -> None:
    # One day of slack: the Muallim's local date can be ahead of UTC.
    if entry_date > datetime.now(UTC).date() + timedelta(days=1):
        raise ProgressRuleError([("entry_date", "The lesson date cannot be in the future.")])


def _audit_values(entry: ProgressEntry) -> dict[str, Any]:
    values: dict[str, Any] = {field: getattr(entry, field) for field in PORTION_FIELDS}
    values.update(
        book_id=str(entry.book_id) if entry.book_id else None,
        subject_id=str(entry.subject_id),
        entry_date=entry.entry_date.isoformat(),
        lesson_type=entry.lesson_type.value,
        outcome=entry.outcome.value,
        quality_rating=entry.quality_rating,
        remarks=entry.remarks,
    )
    return values


def changed_values(
    before: dict[str, Any], after: dict[str, Any]
) -> dict[str, dict[str, Any]] | None:
    """Before and after of only the fields that changed; None when nothing did."""
    changed = sorted(key for key in after if after[key] != before.get(key))
    if not changed:
        return None
    return {
        "before": {key: before.get(key) for key in changed},
        "after": {key: after[key] for key in changed},
    }


def create_entry(db: Session, actor: User, student: Student, data: dict[str, Any]) -> ProgressEntry:
    if student.status is StudentStatus.LEFT:
        raise ProgressRuleError([("student", "Restore the student before recording lessons.")])
    _check_subject(db, data["subject_id"])
    _check_date(data["entry_date"])
    portion = check_portion(db, data)
    book_id = check_book(db, data.get("book_id"), portion)
    # A client-made id (MU-064) when given; otherwise the database default.
    chosen_id = {"id": data["id"]} if data.get("id") else {}
    entry = ProgressEntry(
        **chosen_id,
        student_id=student.id,
        subject_id=data["subject_id"],
        entry_date=data["entry_date"],
        lesson_type=data["lesson_type"],
        outcome=data["outcome"],
        quality_rating=data.get("quality_rating"),
        remarks=data.get("remarks"),
        recorded_by=actor.id,
        book_id=book_id,
        **portion,
    )
    db.add(entry)
    db.flush()
    record_audit(
        db,
        actor_user_id=actor.id,
        action="create",
        entity_type="progress_entry",
        entity_id=entry.id,
        changes={"after": _audit_values(entry)},
    )
    notifications.lesson_recorded(db, student, entry)
    db.flush()
    db.refresh(entry)
    return entry


def _visible(query: Select[Any], user: User, *, include_voided: bool) -> Select[Any]:
    if user.role is UserRole.MUALLIM and include_voided:
        return query
    return query.where(ProgressEntry.voided_at.is_(None))


def get_entry(db: Session, user: User, student: Student, entry_id: uuid.UUID) -> ProgressEntry:
    """By entry id AND student id (PC3). Voided entries: Muallim only."""
    entry: ProgressEntry | None = db.scalar(
        _visible(
            select(ProgressEntry).where(
                ProgressEntry.id == entry_id, ProgressEntry.student_id == student.id
            ),
            user,
            include_voided=True,
        )
    )
    if entry is None:
        raise ProgressNotFoundError
    return entry


def list_entries(
    db: Session,
    user: User,
    student: Student,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    subject_id: uuid.UUID | None = None,
    lesson_type: LessonType | None = None,
    include_voided: bool = False,
    limit: int = 20,
    offset: int = 0,
) -> ProgressPageResult:
    """The student's entries, newest first."""
    query = _visible(
        select(ProgressEntry).where(ProgressEntry.student_id == student.id),
        user,
        include_voided=include_voided,
    )
    if date_from:
        query = query.where(ProgressEntry.entry_date >= date_from)
    if date_to:
        query = query.where(ProgressEntry.entry_date <= date_to)
    if subject_id:
        query = query.where(ProgressEntry.subject_id == subject_id)
    if lesson_type:
        query = query.where(ProgressEntry.lesson_type == lesson_type)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(
            ProgressEntry.entry_date.desc(), ProgressEntry.created_at.desc(), ProgressEntry.id
        )
        .limit(limit)
        .offset(offset)
    ).all()
    return ProgressPageResult(items=list(items), total=total)


def update_entry(
    db: Session, actor: User, entry: ProgressEntry, changes: dict[str, Any]
) -> ProgressEntry:
    """Edit a (not voided) entry; audited with before and after of the changed fields."""
    if entry.voided_at is not None:
        raise ProgressRuleError([("entry", "A voided entry cannot be edited.")])
    for required in ("subject_id", "entry_date", "lesson_type", "outcome"):
        if required in changes and changes[required] is None:
            raise ProgressRuleError([(required, "This field cannot be empty.")])
    if "subject_id" in changes and changes["subject_id"] != entry.subject_id:
        _check_subject(db, changes["subject_id"])
    if changes.get("entry_date") is not None:
        _check_date(changes["entry_date"])
    before = _audit_values(entry)
    if "book_id" in changes or any(field in changes for field in PORTION_FIELDS):
        merged = {field: getattr(entry, field) for field in PORTION_FIELDS}
        merged.update({k: v for k, v in changes.items() if k in PORTION_FIELDS})
        # A new starting surah without a new end means "within the new surah".
        if "surah_from" in changes and "surah_to" not in changes:
            merged["surah_to"] = None
        checked = check_portion(db, merged)
        book_id = changes.get("book_id", entry.book_id)
        entry.book_id = check_book(db, book_id, checked, keep=entry.book_id)
        for field, value in checked.items():
            setattr(entry, field, value)
    for field in (
        "subject_id",
        "entry_date",
        "lesson_type",
        "outcome",
        "quality_rating",
        "remarks",
    ):
        if field in changes:
            setattr(entry, field, changes[field])
    diff = changed_values(before, _audit_values(entry))
    if diff:
        record_audit(
            db,
            actor_user_id=actor.id,
            action="update",
            entity_type="progress_entry",
            entity_id=entry.id,
            changes=diff,
        )
    db.flush()
    db.refresh(entry)
    return entry


def void_entry(db: Session, actor: User, entry: ProgressEntry, *, reason: str) -> ProgressEntry:
    if entry.voided_at is not None:
        raise AlreadyVoidedError
    entry.voided_at = datetime.now(UTC)
    entry.void_reason = reason
    record_audit(
        db,
        actor_user_id=actor.id,
        action="void",
        entity_type="progress_entry",
        entity_id=entry.id,
        changes={"after": {"void_reason": reason}},
    )
    notifications.withdraw(db, "progress_entry", entry.id)
    db.flush()
    db.refresh(entry)
    return entry


def summary(db: Session, student: Student, *, today: date | None = None) -> list[SubjectSummary]:
    """Per subject with entries: the latest, and count and average rating over 30 days."""
    since = (today or datetime.now(UTC).date()) - timedelta(days=29)
    live = ProgressEntry.voided_at.is_(None)
    newest_first = (
        func.row_number()
        .over(
            partition_by=ProgressEntry.subject_id,
            order_by=(ProgressEntry.entry_date.desc(), ProgressEntry.created_at.desc()),
        )
        .label("position")
    )
    ranked = (
        select(ProgressEntry.id, newest_first)
        .where(ProgressEntry.student_id == student.id, live)
        .subquery()
    )
    latest_ids = select(ranked.c.id).where(ranked.c.position == 1)
    latest = db.scalars(select(ProgressEntry).where(ProgressEntry.id.in_(latest_ids))).all()
    recent = {
        subject_id: (count, avg)
        for subject_id, count, avg in db.execute(
            select(
                ProgressEntry.subject_id,
                func.count(),
                func.avg(ProgressEntry.quality_rating),
            )
            .where(ProgressEntry.student_id == student.id, live, ProgressEntry.entry_date >= since)
            .group_by(ProgressEntry.subject_id)
        ).all()
    }
    subjects = {
        subject.id: subject
        for subject in db.scalars(
            select(Subject).where(Subject.id.in_([entry.subject_id for entry in latest]))
        )
    }
    result = []
    for entry in latest:
        count, avg = recent.get(entry.subject_id, (0, None))
        result.append(
            SubjectSummary(
                subject=subjects[entry.subject_id],
                latest=entry,
                entries_last_30_days=count,
                average_rating_last_30_days=round(float(avg), 1) if avg is not None else None,
            )
        )
    result.sort(key=lambda item: (item.subject.sort_order, item.subject.name.lower()))
    return result
