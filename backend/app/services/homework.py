"""Homework (MU-055): assign (one or several students), scoped reads, due list, edit and
review, void. Never commits.

Items are always fetched by their id **and** the student's id (PC3). Reviewed homework
can have its review corrected but never goes back to ``assigned``.
"""

import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models import Homework, HomeworkStatus, Student, StudentStatus, Subject, User, UserRole
from app.services import notifications
from app.services.audit import record_audit
from app.services.progress import changed_values

REVIEW_FIELDS = ("reviewed_on", "quality_rating", "review_remarks")
CONTENT_FIELDS = ("title", "instructions", "subject_id", "assigned_on", "due_on")


class HomeworkNotFoundError(Exception):
    pass


class HomeworkRuleError(Exception):
    """``problems`` lists (field, issue) pairs."""

    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(issue for _, issue in problems))
        self.problems = problems


class ReopenError(Exception):
    """Reviewed homework cannot go back to ``assigned``."""


class AlreadyVoidedError(Exception):
    pass


@dataclass(frozen=True)
class HomeworkPageResult:
    items: list[Homework]
    total: int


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


def _check_dates(assigned_on: date, due_on: date) -> list[tuple[str, str]]:
    problems = []
    if assigned_on > _latest_allowed():
        problems.append(("assigned_on", "The assigned date cannot be in the future."))
    if due_on < assigned_on:
        problems.append(("due_on", "The due date cannot be before the assigned date."))
    return problems


def _audit_values(item: Homework) -> dict[str, Any]:
    return {
        "title": item.title,
        "instructions": item.instructions,
        "subject_id": str(item.subject_id) if item.subject_id else None,
        "assigned_on": item.assigned_on.isoformat(),
        "due_on": item.due_on.isoformat(),
        "status": item.status.value,
        "reviewed_on": item.reviewed_on.isoformat() if item.reviewed_on else None,
        "quality_rating": item.quality_rating,
        "review_remarks": item.review_remarks,
    }


def _audit(db: Session, actor: User, item: Homework, action: str, changes: dict[str, Any]) -> None:
    record_audit(
        db,
        actor_user_id=actor.id,
        action=action,
        entity_type="homework",
        entity_id=item.id,
        changes=changes,
    )


def check_new(db: Session, student: Student | None, data: dict[str, Any]) -> list[tuple[str, str]]:
    """Problems with assigning ``data`` to ``student`` (None = not found)."""
    problems: list[tuple[str, str]] = []
    if student is not None and student.status is StudentStatus.LEFT:
        problems.append(("student", f"{student.full_name} is archived."))
    problems += _check_subject(db, data.get("subject_id"))
    problems += _check_dates(data.get("assigned_on") or today(), data["due_on"])
    return problems


def _add(db: Session, actor: User, student: Student, data: dict[str, Any]) -> Homework:
    item = Homework(
        student_id=student.id,
        subject_id=data.get("subject_id"),
        title=data["title"],
        instructions=data.get("instructions"),
        assigned_on=data.get("assigned_on") or today(),
        due_on=data["due_on"],
        status=HomeworkStatus.ASSIGNED,
        recorded_by=actor.id,
    )
    db.add(item)
    db.flush()
    _audit(db, actor, item, "create", {"after": _audit_values(item)})
    notifications.homework_assigned(db, student, item)
    return item


def assign(db: Session, actor: User, student: Student, data: dict[str, Any]) -> Homework:
    problems = check_new(db, student, data)
    if problems:
        raise HomeworkRuleError(problems)
    item = _add(db, actor, student, data)
    db.flush()
    db.refresh(item)
    return item


def assign_many(
    db: Session, actor: User, students: list[Student | None], data: dict[str, Any]
) -> list[Homework]:
    """Same homework for each student (None = not found); one problem assigns nothing.
    Student problems are named ``student_ids.<n>``; shared ones by their field."""
    problems: list[tuple[str, str]] = []
    shared = check_new(db, None, data)
    problems += shared
    ids = [student.id for student in students if student is not None]
    repeated = {sid for sid, count in Counter(ids).items() if count > 1}
    for index, student in enumerate(students):
        field = f"student_ids.{index}"
        if student is None:
            problems.append((field, "Student not found."))
        elif student.id in repeated:
            problems.append((field, "This student is listed more than once."))
        elif student.status is StudentStatus.LEFT:
            problems.append((field, f"{student.full_name} is archived."))
    if problems:
        raise HomeworkRuleError(problems)
    items = [_add(db, actor, student, data) for student in students if student is not None]
    db.flush()
    for item in items:
        db.refresh(item)
    return items


def _visible(query: Select[Any], user: User, *, include_voided: bool) -> Select[Any]:
    if user.role is UserRole.MUALLIM and include_voided:
        return query
    return query.where(Homework.voided_at.is_(None))


def get_item(db: Session, user: User, student: Student, homework_id: uuid.UUID) -> Homework:
    """By homework id AND student id (PC3). Voided items: Muallim only."""
    item: Homework | None = db.scalar(
        _visible(
            select(Homework).where(Homework.id == homework_id, Homework.student_id == student.id),
            user,
            include_voided=user.role is UserRole.MUALLIM,
        )
    )
    if item is None:
        raise HomeworkNotFoundError
    return item


def list_items(
    db: Session,
    user: User,
    student: Student,
    *,
    statuses: list[HomeworkStatus] | None = None,
    include_voided: bool = False,
    limit: int = 20,
    offset: int = 0,
) -> HomeworkPageResult:
    """The student's homework, latest due date first."""
    query = _visible(
        select(Homework).where(Homework.student_id == student.id),
        user,
        include_voided=include_voided,
    )
    if statuses:
        query = query.where(Homework.status.in_(statuses))
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(Homework.due_on.desc(), Homework.created_at.desc(), Homework.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return HomeworkPageResult(items=list(items), total=total)


def due(db: Session, on: date, *, overdue_only: bool = False) -> list[tuple[Homework, Student]]:
    """Unreviewed, not voided homework due by ``on`` (before it, if ``overdue_only``),
    for students who have not left; oldest due date first."""
    limit = Homework.due_on < on if overdue_only else Homework.due_on <= on
    rows = db.execute(
        select(Homework, Student)
        .join(Student, Student.id == Homework.student_id)
        .where(
            Homework.status == HomeworkStatus.ASSIGNED,
            Homework.voided_at.is_(None),
            Student.status != StudentStatus.LEFT,
            limit,
        )
        .order_by(Homework.due_on, func.lower(Student.full_name), Homework.created_at)
    ).all()
    return [(item, student) for item, student in rows]


def update(db: Session, actor: User, item: Homework, changes: dict[str, Any]) -> Homework:
    """Edit and/or review (audited). See the module docstring for the review rules."""
    if item.voided_at is not None:
        raise HomeworkRuleError([("homework", "Voided homework cannot be changed.")])
    problems: list[tuple[str, str]] = []
    for required in ("title", "assigned_on", "due_on", "status"):
        if required in changes and changes[required] is None:
            problems.append((required, "This field cannot be empty."))
    if problems:
        raise HomeworkRuleError(problems)

    status = changes.get("status", item.status)
    if item.status is not HomeworkStatus.ASSIGNED and status is HomeworkStatus.ASSIGNED:
        raise ReopenError
    assigned_on = changes.get("assigned_on", item.assigned_on)
    due_on = changes.get("due_on", item.due_on)
    if "subject_id" in changes and changes["subject_id"] != item.subject_id:
        problems += _check_subject(db, changes["subject_id"])
    if "assigned_on" in changes or "due_on" in changes:
        problems += _check_dates(assigned_on, due_on)

    review: dict[str, Any] = {}
    if status is HomeworkStatus.ASSIGNED:
        for field in REVIEW_FIELDS:
            if changes.get(field) is not None:
                problems.append((field, "Choose completed, incomplete or excused to review."))
    else:
        reviewed_on = changes.get("reviewed_on") or item.reviewed_on or today()
        if reviewed_on > _latest_allowed():
            problems.append(("reviewed_on", "The review date cannot be in the future."))
        elif reviewed_on < assigned_on:
            problems.append(("reviewed_on", "The review date cannot be before the assigned date."))
        rating = changes.get("quality_rating", item.quality_rating)
        if status is HomeworkStatus.EXCUSED:
            if changes.get("quality_rating") is not None:
                problems.append(("quality_rating", "Excused homework is not rated."))
            rating = None
        review = {
            "status": status,
            "reviewed_on": reviewed_on,
            "quality_rating": rating,
            "review_remarks": changes.get("review_remarks", item.review_remarks),
        }
    if problems:
        raise HomeworkRuleError(problems)

    before = _audit_values(item)
    first_review = item.status is HomeworkStatus.ASSIGNED and status is not HomeworkStatus.ASSIGNED
    for field in CONTENT_FIELDS:
        if field in changes:
            setattr(item, field, changes[field])
    for field, value in review.items():
        setattr(item, field, value)
    diff = changed_values(before, _audit_values(item))
    if diff:
        _audit(db, actor, item, "update", diff)
    if first_review:
        student = db.get(Student, item.student_id)
        if student is not None:
            notifications.homework_reviewed(db, student, item)
    db.flush()
    db.refresh(item)
    return item


def void(db: Session, actor: User, item: Homework, *, reason: str) -> Homework:
    if item.voided_at is not None:
        raise AlreadyVoidedError
    item.voided_at = datetime.now(UTC)
    item.void_reason = reason
    _audit(db, actor, item, "void", {"after": {"void_reason": reason}})
    notifications.withdraw(db, "homework", item.id)
    db.flush()
    db.refresh(item)
    return item


def mark_seen(db: Session, parent: User, item: Homework) -> Homework:
    """Record that a linked parent saw the homework (MU-065); only the first time counts."""
    if item.seen_at is None:
        item.seen_at = datetime.now(UTC)
        item.seen_by = parent.id
        db.flush()
        _audit(db, parent, item, "mark_seen", {"after": {"seen_at": item.seen_at.isoformat()}})
    return item
