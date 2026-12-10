"""Student records: create, scoped reads, edit and archive. Never commits.

Every read of a student goes through ``get_accessible_student`` or ``list_students``,
which apply ROLE-PERMISSIONS §3: the Muallim sees everyone, a parent only linked
children, a student only themself. Out-of-scope students look the same as missing ones.
"""

import uuid
from dataclasses import dataclass
from datetime import date
from typing import Any, Literal

from sqlalchemy import Select, exists, func, select
from sqlalchemy.orm import Session

from app.models import ParentStudentLink, Student, StudentStatus, User, UserRole
from app.services.audit import record_audit

StatusFilter = Literal["active", "paused", "left", "current", "all"]


class StudentNotFoundError(Exception):
    """No such student, or not one the user may see (deliberately not told apart)."""


class StudentRuleError(Exception):
    """An edit breaks a student rule; ``field`` names the input at fault."""

    def __init__(self, field: str, issue: str) -> None:
        super().__init__(issue)
        self.field = field
        self.issue = issue


@dataclass(frozen=True)
class StudentPageResult:
    items: list[Student]
    total: int


def _scoped[Q: Select[Any]](query: Q, user: User) -> Q:
    if user.role is UserRole.MUALLIM:
        return query
    if user.role is UserRole.PARENT:
        linked = exists().where(
            ParentStudentLink.student_id == Student.id,
            ParentStudentLink.parent_user_id == user.id,
        )
        return query.where(linked)
    return query.where(Student.user_id == user.id)


def scope_query[Q: Select[*tuple[Any, ...]]](query: Q, user: User) -> Q:
    """``query`` (which selects from ``students``) limited to the students ``user`` may see."""
    return _scoped(query, user)


def get_accessible_student(db: Session, user: User, student_id: uuid.UUID) -> Student:
    """The student, if ``user`` may see them; otherwise StudentNotFoundError (404)."""
    student = db.scalar(_scoped(select(Student).where(Student.id == student_id), user))
    if student is None:
        raise StudentNotFoundError
    return student


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_students(
    db: Session,
    user: User,
    *,
    q: str | None = None,
    status: StatusFilter | None = None,
    limit: int = 20,
    offset: int = 0,
) -> StudentPageResult:
    """Students the user may see, sorted by name.

    Default status: ``current`` (active and paused) for the Muallim, so archived
    students are hidden until asked for; ``all`` for parents and students, who keep
    seeing an archived child's or their own history.
    """
    effective = status or ("current" if user.role is UserRole.MUALLIM else "all")
    query = _scoped(select(Student), user)
    if effective == "current":
        query = query.where(Student.status != StudentStatus.LEFT)
    elif effective != "all":
        query = query.where(Student.status == StudentStatus(effective))
    if q and q.strip():
        query = query.where(Student.full_name.ilike(f"%{_escape_like(q.strip())}%", escape="\\"))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(func.lower(Student.full_name), Student.id).limit(limit).offset(offset)
    ).all()
    return StudentPageResult(items=list(items), total=total)


def _audit_values(student: Student) -> dict[str, Any]:
    # Notes are private free text: the audit log records that they changed, not what they say.
    return {
        "full_name": student.full_name,
        "enrolled_on": student.enrolled_on.isoformat(),
        "status": student.status.value,
        "left_on": student.left_on.isoformat() if student.left_on else None,
        "muallim_notes": "(set)" if student.muallim_notes else None,
    }


def create_student(
    db: Session,
    actor: User,
    *,
    full_name: str,
    enrolled_on: date,
    muallim_notes: str | None = None,
) -> Student:
    student = Student(
        full_name=full_name,
        enrolled_on=enrolled_on,
        status=StudentStatus.ACTIVE,
        muallim_notes=muallim_notes,
    )
    db.add(student)
    db.flush()
    record_audit(
        db,
        actor_user_id=actor.id,
        action="create",
        entity_type="student",
        entity_id=student.id,
        changes={"after": _audit_values(student)},
    )
    db.flush()
    db.refresh(student)
    return student


def update_student(db: Session, actor: User, student: Student, changes: dict[str, Any]) -> Student:
    """Apply the fields in ``changes`` (only those the client sent).

    Archiving: ``status=left`` needs ``left_on`` (sent now or already set). Moving back
    to active or paused clears ``left_on``. ``left_on`` must not be before enrolment.
    """
    before = _audit_values(student)
    for field in ("full_name", "enrolled_on", "muallim_notes"):
        if field in changes:
            if field != "muallim_notes" and changes[field] is None:
                raise StudentRuleError(field, "This field cannot be empty.")
            setattr(student, field, changes[field])
    if changes.get("status") is not None:
        student.status = changes["status"]
    elif "status" in changes:
        raise StudentRuleError("status", "This field cannot be empty.")
    if "left_on" in changes:
        student.left_on = changes["left_on"]

    if student.status is StudentStatus.LEFT:
        if student.left_on is None:
            raise StudentRuleError("left_on", "Give the date the student left.")
    elif "left_on" in changes and changes["left_on"] is not None:
        raise StudentRuleError("left_on", "Only archived students have a leaving date.")
    else:
        student.left_on = None
    if student.left_on is not None and student.left_on < student.enrolled_on:
        raise StudentRuleError("left_on", "The leaving date cannot be before enrolment.")

    after = _audit_values(student)
    if after != before:
        changed = sorted(key for key in after if after[key] != before[key])
        record_audit(
            db,
            actor_user_id=actor.id,
            action="archive"
            if after["status"] == "left" and before["status"] != "left"
            else "update",
            entity_type="student",
            entity_id=student.id,
            changes={
                "before": {key: before[key] for key in changed},
                "after": {key: after[key] for key in changed},
            },
        )
    db.flush()
    db.refresh(student)
    return student


def has_login(student: Student) -> bool:
    return student.user_id is not None
