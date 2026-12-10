"""Notifications (MU-058): who is told about a record, what they are told, and their own
list. Never commits: notifications are added in the caller's transaction, so they exist
only if the record does.

Recipients are the student's active linked parents and the student's own active login;
archived students generate none. Text names the child and the record only (subject,
portion, title, dates, status) and never the Muallim's private notes.
"""

import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any, Protocol

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.models import (
    AttendanceRecord,
    Book,
    Homework,
    HomeworkStatus,
    LessonType,
    MeetingInvitation,
    MeetingProvider,
    Mistake,
    MistakeSeverity,
    Notification,
    NotificationType,
    ParentStudentLink,
    ProgressEntry,
    QuranSurah,
    RevisionItem,
    Student,
    StudentStatus,
    Subject,
    User,
    UserRole,
)
from app.models.notification import BODY_MAX, TITLE_MAX
from app.services import push


class NotificationNotFoundError(Exception):
    pass


@dataclass(frozen=True)
class NotificationPageResult:
    items: list[Notification]
    total: int


class _Portion(Protocol):
    surah_from: int | None
    ayah_from: int | None
    surah_to: int | None
    ayah_to: int | None
    page_from: int | None
    page_to: int | None
    book_lesson: int | None
    portion_text: str | None


DASH = "\u2013"  # en dash, as the app uses in ranges
LESSON_TYPES = {
    LessonType.SABAQ: "Sabaq",
    LessonType.SABQI: "Sabqi",
    LessonType.MANZIL: "Manzil",
    LessonType.GENERAL: "Lesson",
}
OUTCOMES = {"completed": "completed", "partial": "partly done", "repeat": "to repeat"}
HOMEWORK_RESULTS = {
    HomeworkStatus.COMPLETED: "completed",
    HomeworkStatus.INCOMPLETE: "incomplete",
    HomeworkStatus.EXCUSED: "excused",
}


# --- text -----------------------------------------------------------------------------------


def clip(text: str, limit: int) -> str:
    """At most ``limit`` characters, ending in an ellipsis when cut."""
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def day_text(day: date) -> str:
    """``10 Dec 2026``, as the app shows dates."""
    return f"{day.day} {day.strftime('%b %Y')}"


def portion_text(portion: _Portion, surah_names: dict[int, str]) -> str:
    """One line for a portion, as the app writes it (``An-Naba 1`` en dash ``16``)."""

    def name(number: int) -> str:
        return surah_names.get(number, f"Surah {number}")

    parts: list[str] = []
    if portion.surah_from is not None:
        end = portion.surah_to or portion.surah_from
        a1, a2 = portion.ayah_from, portion.ayah_to
        start = f"{name(portion.surah_from)} {a1}" if a1 is not None else name(portion.surah_from)
        if end == portion.surah_from:
            parts.append(f"{start}{DASH}{a2}" if a1 is not None and a2 not in (None, a1) else start)
        else:
            finish = f"{name(end)} {a2}" if a2 is not None else name(end)
            parts.append(f"{start} {DASH} {finish}")
    if portion.page_from is not None:
        if portion.page_to not in (None, portion.page_from):
            parts.append(f"Pages {portion.page_from}{DASH}{portion.page_to}")
        else:
            parts.append(f"Page {portion.page_from}")
    if portion.book_lesson is not None:
        parts.append(f"Lesson {portion.book_lesson}")
    if portion.portion_text:
        parts.append(portion.portion_text)
    return " · ".join(parts)


def _surah_names(db: Session, portions: Iterable[_Portion]) -> dict[int, str]:
    numbers = {n for p in portions for n in (p.surah_from, p.surah_to) if n is not None}
    if not numbers:
        return {}
    rows = db.execute(
        select(QuranSurah.id, QuranSurah.name_en).where(QuranSurah.id.in_(numbers))
    ).all()
    return dict(rows)


def _subject_name(db: Session, subject_id: uuid.UUID | None) -> str | None:
    subject = db.get(Subject, subject_id) if subject_id else None
    return subject.name if subject else None


def _join(*parts: str | None) -> str:
    return " · ".join(part for part in parts if part)


# --- who is told -------------------------------------------------------------------------------


def recipients(
    db: Session, student: Student, *, parents: bool = True, student_login: bool = True
) -> list[uuid.UUID]:
    """Active linked parents and the student's own active login; none for archived students."""
    if student.status is StudentStatus.LEFT:
        return []
    found: list[uuid.UUID] = []
    if parents:
        found += db.scalars(
            select(User.id)
            .join(ParentStudentLink, ParentStudentLink.parent_user_id == User.id)
            .where(
                ParentStudentLink.student_id == student.id,
                User.role == UserRole.PARENT,
                User.is_active.is_(True),
            )
            .order_by(User.id)
        ).all()
    if student_login and student.user_id is not None:
        login = db.get(User, student.user_id)
        if login is not None and login.is_active and login.role is UserRole.STUDENT:
            found.append(login.id)
    return found


def notify(
    db: Session,
    student: Student,
    kind: NotificationType,
    title: str,
    body: str,
    *,
    entity_type: str | None,
    entity_id: uuid.UUID | None,
    parents: bool = True,
    student_login: bool = True,
) -> list[Notification]:
    """Add one notification per recipient (in the caller's transaction)."""
    created = [
        Notification(
            recipient_user_id=user_id,
            student_id=student.id,
            type=kind,
            title=clip(title, TITLE_MAX),
            body=clip(body, BODY_MAX),
            entity_type=entity_type,
            entity_id=entity_id,
        )
        for user_id in recipients(db, student, parents=parents, student_login=student_login)
    ]
    db.add_all(created)
    db.flush()
    # The same news as a push to the recipients' phones, after the save commits (MU-065).
    push.queue(
        db,
        [item.recipient_user_id for item in created],
        clip(title, TITLE_MAX),
        {"type": kind.value, "student_id": str(student.id)},
    )
    return created


def withdraw(db: Session, entity_type: str, entity_id: uuid.UUID) -> int:
    """Delete the notifications about a record (it was voided)."""
    result = db.execute(
        delete(Notification).where(
            Notification.entity_type == entity_type, Notification.entity_id == entity_id
        )
    )
    return int(result.rowcount or 0)  # type: ignore[attr-defined]


# --- events -------------------------------------------------------------------------------------


def lesson_recorded(db: Session, student: Student, entry: ProgressEntry) -> None:
    where = portion_text(entry, _surah_names(db, [entry]))
    book = db.get(Book, entry.book_id) if entry.book_id else None
    if book is not None:  # MU-070: "Noorani Qaida · Pages 3-5"
        where = _join(book.title, where)
    result = OUTCOMES.get(entry.outcome.value, entry.outcome.value)
    rating = f"rated {entry.quality_rating}/5" if entry.quality_rating else None
    notify(
        db,
        student,
        NotificationType.PROGRESS_RECORDED,
        f"New lesson for {student.full_name}",
        _join(
            _subject_name(db, entry.subject_id),
            LESSON_TYPES.get(entry.lesson_type, "Lesson"),
            where,
            result,
            rating,
            day_text(entry.entry_date),
        ),
        entity_type="progress_entry",
        entity_id=entry.id,
    )


def homework_assigned(db: Session, student: Student, item: Homework) -> None:
    notify(
        db,
        student,
        NotificationType.HOMEWORK_ASSIGNED,
        f"Homework for {student.full_name}",
        _join(item.title, _subject_name(db, item.subject_id), f"due {day_text(item.due_on)}"),
        entity_type="homework",
        entity_id=item.id,
    )


def homework_reviewed(db: Session, student: Student, item: Homework) -> None:
    rating = f"rated {item.quality_rating}/5" if item.quality_rating else None
    notify(
        db,
        student,
        NotificationType.HOMEWORK_REVIEWED,
        f"Homework reviewed for {student.full_name}",
        _join(item.title, HOMEWORK_RESULTS.get(item.status, item.status.value), rating),
        entity_type="homework",
        entity_id=item.id,
    )


def _category(item: Mistake) -> str:
    return item.category.value.replace("_", " ").capitalize()


def mistake_recorded(db: Session, student: Student, item: Mistake) -> None:
    """Only major mistakes are announced."""
    if item.severity is not MistakeSeverity.MAJOR:
        return
    notify(
        db,
        student,
        NotificationType.MISTAKE_RECORDED,
        f"Major mistake to work on for {student.full_name}",
        _join(
            _category(item),
            portion_text(item, _surah_names(db, [item])),
            clip(item.description, 200),
        ),
        entity_type="mistake",
        entity_id=item.id,
    )


def mistake_corrected(db: Session, student: Student, item: Mistake) -> None:
    notify(
        db,
        student,
        NotificationType.MISTAKE_CORRECTED,
        f"Mistake corrected by {student.full_name}",
        _join(
            _category(item),
            portion_text(item, _surah_names(db, [item])),
            clip(item.description, 200),
        ),
        entity_type="mistake",
        entity_id=item.id,
    )


def absence_recorded(db: Session, student: Student, record: AttendanceRecord) -> None:
    """Parents only."""
    notify(
        db,
        student,
        NotificationType.ABSENCE_RECORDED,
        f"{student.full_name} was absent",
        f"Marked absent on {day_text(record.attendance_date)}.",
        entity_type="attendance_record",
        entity_id=record.id,
        student_login=False,
    )


def revision_scheduled(db: Session, student: Student, items: list[RevisionItem]) -> None:
    """The student only, one per batch."""
    if not items:
        return
    days = sorted(item.scheduled_for for item in items)
    if len(items) == 1:
        body = _join(portion_text(items[0], _surah_names(db, items)), f"on {day_text(days[0])}")
    else:
        body = f"{len(items)} revisions from {day_text(days[0])} to {day_text(days[-1])}"
    notify(
        db,
        student,
        NotificationType.REVISION_DUE,
        f"Revision scheduled for {student.full_name}",
        body,
        entity_type="revision",
        entity_id=items[0].id,
        parents=False,
    )


def meeting_invited(db: Session, student: Student, item: MeetingInvitation, minutes: int) -> None:
    """The student and their parents. Never the link: it is read in the app while open."""
    provider = "Zoom" if item.provider is MeetingProvider.ZOOM else "Google Meet"
    notify(
        db,
        student,
        NotificationType.MEETING_INVITATION,
        f"Online class for {student.full_name}",
        f"The Muallim has invited {student.full_name} to a {provider} class. "
        f"Open the app to join; the invitation is open for {minutes} minutes.",
        entity_type="meeting_invitation",
        entity_id=item.id,
    )


# --- the reader's own list ----------------------------------------------------------------------


def list_own(
    db: Session, user: User, *, unread_only: bool = False, limit: int = 20, offset: int = 0
) -> NotificationPageResult:
    query = select(Notification).where(Notification.recipient_user_id == user.id)
    if unread_only:
        query = query.where(Notification.read_at.is_(None))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(Notification.created_at.desc(), Notification.id).limit(limit).offset(offset)
    ).all()
    return NotificationPageResult(items=list(items), total=total)


def unread_count(db: Session, user: User) -> int:
    return (
        db.scalar(
            select(func.count()).where(
                Notification.recipient_user_id == user.id, Notification.read_at.is_(None)
            )
        )
        or 0
    )


def mark_read(db: Session, user: User, notification_id: uuid.UUID) -> Notification:
    """By id AND recipient (S4). Reading twice keeps the first time."""
    item = db.scalar(
        select(Notification).where(
            Notification.id == notification_id, Notification.recipient_user_id == user.id
        )
    )
    if item is None:
        raise NotificationNotFoundError
    if item.read_at is None:
        item.read_at = datetime.now(UTC)
        db.flush()
    return item


def mark_all_read(db: Session, user: User) -> int:
    result = db.execute(
        update(Notification)
        .where(Notification.recipient_user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    return int(result.rowcount or 0)  # type: ignore[attr-defined]


def as_dict(item: Notification) -> dict[str, Any]:
    return {
        "id": item.id,
        "student_id": item.student_id,
        "type": item.type,
        "title": item.title,
        "body": item.body,
        "entity_type": item.entity_type,
        "entity_id": item.entity_id,
        "read_at": item.read_at,
        "created_at": item.created_at,
    }
