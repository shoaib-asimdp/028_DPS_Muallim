"""Revision (MU-057): schedule (one or a batch), scoped reads, due list, results, reschedule.
Never commits.

Items are always fetched by their id **and** the student's id (PC3).

Results: ``pending`` → ``done`` (with ``completed_on``, optional rating), ``missed`` (only once
its day has come) or ``cancelled``. A result never goes back to ``pending`` but can be
corrected, unless the item was rescheduled. Rescheduling marks a pending item missed or
cancelled and creates a new pending item linked by ``rescheduled_from_id``.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import RevisionItem, RevisionStatus, Student, StudentStatus, Subject, User
from app.schemas.progress import PORTION_FIELDS
from app.services import notifications
from app.services.audit import record_audit
from app.services.progress import ProgressRuleError, changed_values, check_portion

MAX_DAYS_AHEAD = 366


class RevisionNotFoundError(Exception):
    pass


class RevisionRuleError(Exception):
    """``problems`` lists (field, issue) pairs."""

    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(issue for _, issue in problems))
        self.problems = problems


class RevisionConflictError(Exception):
    """The change does not fit the item's history (409)."""


@dataclass(frozen=True)
class RevisionPageResult:
    items: list[RevisionItem]
    total: int


@dataclass(frozen=True)
class Links:
    """Where an item was moved from and to: id → (id, scheduled_for)."""

    moved_from: dict[uuid.UUID, tuple[uuid.UUID, date]]
    moved_to: dict[uuid.UUID, tuple[uuid.UUID, date]]


def today() -> date:
    return datetime.now(UTC).date()


def _latest_allowed() -> date:
    # One day of slack: the Muallim's local date can be ahead of UTC.
    return today() + timedelta(days=1)


def _check_subject(db: Session, subject_id: uuid.UUID | None) -> list[tuple[str, str]]:
    if subject_id is None:
        return []
    subject = db.get(Subject, subject_id)
    if subject is None or not subject.is_active:
        return [("subject_id", "Choose an active subject.")]
    return []


def _check_ahead(scheduled_for: date) -> list[tuple[str, str]]:
    if scheduled_for > today() + timedelta(days=MAX_DAYS_AHEAD):
        return [("scheduled_for", "Schedule revision at most a year ahead.")]
    return []


def _portion(db: Session, data: dict[str, Any]) -> tuple[dict[str, Any], list[tuple[str, str]]]:
    try:
        return check_portion(db, data), []
    except ProgressRuleError as problem:
        return {}, problem.problems


def _audit_values(item: RevisionItem) -> dict[str, Any]:
    values: dict[str, Any] = {field: getattr(item, field) for field in PORTION_FIELDS}
    values.update(
        subject_id=str(item.subject_id) if item.subject_id else None,
        scheduled_for=item.scheduled_for.isoformat(),
        status=item.status.value,
        completed_on=item.completed_on.isoformat() if item.completed_on else None,
        quality_rating=item.quality_rating,
        remarks=item.remarks,
    )
    return values


def _audit(
    db: Session, actor: User, item: RevisionItem, action: str, changes: dict[str, Any]
) -> None:
    record_audit(
        db,
        actor_user_id=actor.id,
        action=action,
        entity_type="revision",
        entity_id=item.id,
        changes=changes,
    )


def schedule(
    db: Session, actor: User, student: Student, items: list[dict[str, Any]]
) -> list[RevisionItem]:
    """Schedule all of ``items`` or none; problems are named ``items.<n>.<field>``."""
    problems: list[tuple[str, str]] = []
    if student.status is StudentStatus.LEFT:
        problems.append(("student", f"{student.full_name} is archived."))
    portions: list[dict[str, Any]] = []
    for index, data in enumerate(items):
        portion, item_problems = _portion(db, data)
        item_problems += _check_subject(db, data.get("subject_id"))
        item_problems += _check_ahead(data["scheduled_for"])
        problems += [(f"items.{index}.{field}", issue) for field, issue in item_problems]
        portions.append(portion)
    if problems:
        raise RevisionRuleError(problems)
    created = []
    for data, portion in zip(items, portions, strict=True):
        item = RevisionItem(
            student_id=student.id,
            subject_id=data.get("subject_id"),
            scheduled_for=data["scheduled_for"],
            status=RevisionStatus.PENDING,
            recorded_by=actor.id,
            **{field: portion[field] for field in PORTION_FIELDS},
        )
        db.add(item)
        db.flush()
        _audit(db, actor, item, "create", {"after": _audit_values(item)})
        created.append(item)
    notifications.revision_scheduled(db, student, created)
    db.flush()
    for item in created:
        db.refresh(item)
    return created


def get_item(db: Session, student: Student, revision_id: uuid.UUID) -> RevisionItem:
    """By revision id AND student id (PC3)."""
    item: RevisionItem | None = db.scalar(
        select(RevisionItem).where(
            RevisionItem.id == revision_id, RevisionItem.student_id == student.id
        )
    )
    if item is None:
        raise RevisionNotFoundError
    return item


def list_items(
    db: Session,
    student: Student,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    statuses: list[RevisionStatus] | None = None,
    newest_first: bool = False,
    limit: int = 20,
    offset: int = 0,
) -> RevisionPageResult:
    """The student's revision by date: earliest first, or latest first."""
    query = select(RevisionItem).where(RevisionItem.student_id == student.id)
    if date_from is not None:
        query = query.where(RevisionItem.scheduled_for >= date_from)
    if date_to is not None:
        query = query.where(RevisionItem.scheduled_for <= date_to)
    if statuses:
        query = query.where(RevisionItem.status.in_(statuses))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    if newest_first:
        query = query.order_by(RevisionItem.scheduled_for.desc(), RevisionItem.created_at.desc())
    else:
        query = query.order_by(RevisionItem.scheduled_for, RevisionItem.created_at)
    items = db.scalars(query.order_by(RevisionItem.id).limit(limit).offset(offset)).all()
    return RevisionPageResult(items=list(items), total=total)


def links(db: Session, items: list[RevisionItem]) -> Links:
    ids = {item.id for item in items}
    from_ids = {item.rescheduled_from_id for item in items if item.rescheduled_from_id}
    moved_from: dict[uuid.UUID, tuple[uuid.UUID, date]] = {}
    if from_ids:
        dates = dict(
            db.execute(
                select(RevisionItem.id, RevisionItem.scheduled_for).where(
                    RevisionItem.id.in_(from_ids)
                )
            ).all()
        )
        for item in items:
            if item.rescheduled_from_id in dates:
                moved_from[item.id] = (item.rescheduled_from_id, dates[item.rescheduled_from_id])
    moved_to: dict[uuid.UUID, tuple[uuid.UUID, date]] = {}
    if ids:
        for later_id, source_id, scheduled_for in db.execute(
            select(
                RevisionItem.id, RevisionItem.rescheduled_from_id, RevisionItem.scheduled_for
            ).where(RevisionItem.rescheduled_from_id.in_(ids))
        ).all():
            if source_id is not None:
                moved_to[source_id] = (later_id, scheduled_for)
    return Links(moved_from=moved_from, moved_to=moved_to)


def _was_rescheduled(db: Session, item: RevisionItem) -> bool:
    return (
        db.scalar(select(RevisionItem.id).where(RevisionItem.rescheduled_from_id == item.id))
        is not None
    )


def due(db: Session, on: date, *, overdue_only: bool = False) -> list[tuple[RevisionItem, Student]]:
    """Pending revision scheduled up to ``on`` (before it, if ``overdue_only``), for students
    who have not left; oldest first."""
    limit = RevisionItem.scheduled_for < on if overdue_only else RevisionItem.scheduled_for <= on
    rows = db.execute(
        select(RevisionItem, Student)
        .join(Student, Student.id == RevisionItem.student_id)
        .where(
            RevisionItem.status == RevisionStatus.PENDING,
            Student.status != StudentStatus.LEFT,
            limit,
        )
        .order_by(
            RevisionItem.scheduled_for, func.lower(Student.full_name), RevisionItem.created_at
        )
    ).all()
    return [(item, student) for item, student in rows]


def result_problems(
    status: RevisionStatus,
    scheduled_for: date,
    changes: dict[str, Any],
) -> list[tuple[str, str]]:
    """What is wrong with recording ``status`` (with these changes) for a revision on
    ``scheduled_for``. Pure, so the transitions can be unit-tested."""
    problems: list[tuple[str, str]] = []
    if status is RevisionStatus.DONE:
        completed_on = changes.get("completed_on")
        if completed_on is not None and completed_on > _latest_allowed():
            problems.append(("completed_on", "The day it was done cannot be in the future."))
        return problems
    if changes.get("completed_on") is not None:
        problems.append(("completed_on", "Only done revision has a day it was done."))
    if changes.get("quality_rating") is not None:
        problems.append(("quality_rating", "Only done revision is rated."))
    if status is RevisionStatus.MISSED and scheduled_for > _latest_allowed():
        problems.append(("status", "Only revision whose day has come can be missed."))
    return problems


def update(db: Session, actor: User, item: RevisionItem, changes: dict[str, Any]) -> RevisionItem:
    """Edit while pending, and/or record or correct the result (audited)."""
    problems: list[tuple[str, str]] = []
    for required in ("scheduled_for", "status"):
        if required in changes and changes[required] is None:
            problems.append((required, "This field cannot be empty."))
    if problems:
        raise RevisionRuleError(problems)

    status: RevisionStatus = changes.get("status", item.status)
    if item.status is not RevisionStatus.PENDING and status is RevisionStatus.PENDING:
        raise RevisionConflictError("A recorded result cannot go back to pending.")
    if status is not item.status and _was_rescheduled(db, item):
        raise RevisionConflictError("This revision was rescheduled; its result stays.")

    scheduled_for = changes.get("scheduled_for", item.scheduled_for)
    if "scheduled_for" in changes and scheduled_for != item.scheduled_for:
        if item.status is not RevisionStatus.PENDING:
            problems.append(("scheduled_for", "Only pending revision can be moved."))
        problems += _check_ahead(scheduled_for)
    if "subject_id" in changes and changes["subject_id"] != item.subject_id:
        problems += _check_subject(db, changes["subject_id"])
    portion: dict[str, Any] | None = None
    if any(field in changes for field in PORTION_FIELDS):
        merged = {field: changes.get(field, getattr(item, field)) for field in PORTION_FIELDS}
        if "surah_from" in changes and "surah_to" not in changes:
            merged["surah_to"] = None  # refilled from surah_from
        portion, portion_problems = _portion(db, merged)
        problems += portion_problems
    problems += result_problems(status, scheduled_for, changes)
    if problems:
        raise RevisionRuleError(problems)

    before = _audit_values(item)
    if "scheduled_for" in changes:
        item.scheduled_for = scheduled_for
    if "subject_id" in changes:
        item.subject_id = changes["subject_id"]
    if portion is not None:
        for field in PORTION_FIELDS:
            setattr(item, field, portion[field])
    item.status = status
    if status is RevisionStatus.DONE:
        item.completed_on = changes.get("completed_on") or item.completed_on or today()
        item.quality_rating = changes.get("quality_rating", item.quality_rating)
    else:
        item.completed_on = None
        item.quality_rating = None
    if "remarks" in changes:
        item.remarks = changes["remarks"]
    diff = changed_values(before, _audit_values(item))
    if diff:
        _audit(db, actor, item, "update", diff)
    db.flush()
    db.refresh(item)
    return item


def reschedule(
    db: Session,
    actor: User,
    student: Student,
    item: RevisionItem,
    *,
    scheduled_for: date,
    mark_as: RevisionStatus | None = None,
    remarks: str | None = None,
) -> RevisionItem:
    """Move revision to a later day: the original keeps its record (missed or cancelled) and
    a new pending item with the same subject and portion is created. Returns the new item."""
    if item.status is RevisionStatus.DONE:
        raise RevisionConflictError("Done revision cannot be rescheduled.")
    if _was_rescheduled(db, item):
        raise RevisionConflictError("This revision is already rescheduled.")
    problems: list[tuple[str, str]] = []
    if student.status is StudentStatus.LEFT:
        problems.append(("student", f"{student.full_name} is archived."))
    if scheduled_for <= item.scheduled_for:
        problems.append(("scheduled_for", f"Choose a day after {item.scheduled_for.isoformat()}."))
    elif scheduled_for < today() - timedelta(days=1):
        problems.append(("scheduled_for", "The new day cannot be in the past."))
    problems += _check_ahead(scheduled_for)
    if item.status is RevisionStatus.PENDING:
        if mark_as is None:
            mark_as = (
                RevisionStatus.MISSED
                if item.scheduled_for <= _latest_allowed()
                else RevisionStatus.CANCELLED
            )
        problems += [
            ("mark_as", issue) for _, issue in result_problems(mark_as, item.scheduled_for, {})
        ]
    elif mark_as is not None and mark_as is not item.status:
        problems.append(("mark_as", f"This revision is already {item.status.value}."))
    if problems:
        raise RevisionRuleError(problems)

    before = _audit_values(item)
    if item.status is RevisionStatus.PENDING and mark_as is not None:
        item.status = mark_as
    if remarks is not None:
        item.remarks = remarks
    later = RevisionItem(
        student_id=item.student_id,
        subject_id=item.subject_id,
        scheduled_for=scheduled_for,
        status=RevisionStatus.PENDING,
        rescheduled_from_id=item.id,
        recorded_by=actor.id,
        **{field: getattr(item, field) for field in PORTION_FIELDS},
    )
    db.add(later)
    db.flush()
    diff = changed_values(before, _audit_values(item)) or {"before": {}, "after": {}}
    diff["after"]["rescheduled_to"] = scheduled_for.isoformat()
    _audit(db, actor, item, "reschedule", diff)
    _audit(
        db,
        actor,
        later,
        "create",
        {"after": {**_audit_values(later), "rescheduled_from": item.scheduled_for.isoformat()}},
    )
    db.flush()
    db.refresh(item)
    db.refresh(later)
    return later
