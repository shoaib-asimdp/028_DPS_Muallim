"""Privacy requests (MU-061, MU-050): export or delete one student's data. CLI only.

These are the one place the application deletes official records or audit rows: a family
has asked for it, and the operator confirms by typing the student's name. Nothing here is
reachable over HTTP.
"""

import enum
import uuid
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import delete, func, inspect, or_, select, update
from sqlalchemy.orm import Session

from app.models import (
    AttendanceRecord,
    AuditLog,
    Homework,
    MeetingInvitation,
    MeetingRoom,
    Mistake,
    MistakeCorrection,
    Notification,
    ParentStudentLink,
    ProgressEntry,
    RefreshToken,
    RevisionItem,
    Student,
    Subject,
    User,
)
from app.services.audit import record_audit

EXPORT_FORMAT = 1
# Never exported: credentials, and other people's internal IDs.
SECRET_FIELDS = {"password_hash", "token_version", "failed_login_count", "locked_until"}
INTERNAL_FIELDS = {"recorded_by", "student_id", "subject_id"}


class PrivacyStudentNotFoundError(Exception):
    pass


def _value(value: Any) -> Any:
    if isinstance(value, datetime | date):
        return value.isoformat()
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, enum.Enum):
        return value.value
    return value


def row_dict(row: Any, *, skip: set[str] = INTERNAL_FIELDS) -> dict[str, Any]:
    """A model row as JSON-ready values, without the skipped columns."""
    return {
        attr.key: _value(getattr(row, attr.key))
        for attr in inspect(row).mapper.column_attrs
        if attr.key not in skip and attr.key not in SECRET_FIELDS
    }


def _student(db: Session, student_id: uuid.UUID) -> Student:
    student = db.get(Student, student_id)
    if student is None:
        raise PrivacyStudentNotFoundError
    return student


def export_student(db: Session, student_id: uuid.UUID) -> dict[str, Any]:
    """Everything stored about one student, as plain JSON values."""
    student = _student(db, student_id)
    subjects = {subject.id: subject.name for subject in db.scalars(select(Subject))}

    def with_subject(row: Any) -> dict[str, Any]:
        data = row_dict(row)
        data["subject"] = subjects.get(row.subject_id) if row.subject_id else None
        return data

    def rows(model: Any, order: Any) -> list[Any]:
        return list(db.scalars(select(model).where(model.student_id == student.id).order_by(order)))

    login = db.get(User, student.user_id) if student.user_id else None
    parents = db.execute(
        select(User, ParentStudentLink.relationship)
        .join(ParentStudentLink, ParentStudentLink.parent_user_id == User.id)
        .where(ParentStudentLink.student_id == student.id)
        .order_by(User.full_name)
    ).all()
    mistakes = rows(Mistake, Mistake.noticed_on)
    corrections: dict[uuid.UUID, list[MistakeCorrection]] = {}
    for check in db.scalars(
        select(MistakeCorrection)
        .where(MistakeCorrection.mistake_id.in_([m.id for m in mistakes]))
        .order_by(MistakeCorrection.checked_on, MistakeCorrection.created_at)
    ):
        corrections.setdefault(check.mistake_id, []).append(check)

    return {
        "format": EXPORT_FORMAT,
        "exported_at": datetime.now(UTC).isoformat(),
        "student": row_dict(student, skip={"user_id"}),
        "login": (
            {key: _value(getattr(login, key)) for key in ("login_id", "is_active", "created_at")}
            if login
            else None
        ),
        "parents": [
            {
                "full_name": parent.full_name,
                "login_id": parent.login_id,
                "phone": parent.phone,
                "relationship": relationship.value,
            }
            for parent, relationship in parents
        ],
        "lessons": [with_subject(e) for e in rows(ProgressEntry, ProgressEntry.entry_date)],
        "attendance": [
            row_dict(r) for r in rows(AttendanceRecord, AttendanceRecord.attendance_date)
        ],
        "homework": [with_subject(h) for h in rows(Homework, Homework.due_on)],
        # MU-069: the meeting link and the classes the student was invited to.
        "meeting_link": (
            row_dict(room, skip=INTERNAL_FIELDS | {"set_by", "meeting_key"})
            if (room := db.get(MeetingRoom, student.id))
            else None
        ),
        "online_classes": [
            row_dict(i, skip=INTERNAL_FIELDS | {"sent_by", "joined_by"})
            for i in rows(MeetingInvitation, MeetingInvitation.sent_at)
        ],
        "mistakes": [
            {
                **with_subject(m),
                "checks": [
                    row_dict(c, skip=INTERNAL_FIELDS | {"mistake_id"})
                    for c in corrections.get(m.id, [])
                ],
            }
            for m in mistakes
        ],
        "revision": [with_subject(r) for r in rows(RevisionItem, RevisionItem.scheduled_for)],
        "notifications": [
            row_dict(n, skip=INTERNAL_FIELDS | {"recipient_user_id"})
            for n in rows(Notification, Notification.created_at)
        ],
    }


@dataclass
class DeletionPlan:
    """What deleting one student removes, worked out before anything is deleted."""

    student: Student
    user_ids: list[uuid.UUID] = field(default_factory=list)
    account_logins: list[str] = field(default_factory=list)
    parents_kept: int = 0
    counts: dict[str, int] = field(default_factory=dict)


def _ids(db: Session, model: Any, student_id: uuid.UUID) -> list[uuid.UUID]:
    return list(db.scalars(select(model.id).where(model.student_id == student_id)))


def plan_deletion(db: Session, student_id: uuid.UUID) -> DeletionPlan:
    student = _student(db, student_id)
    plan = DeletionPlan(student=student)
    accounts: list[User] = []
    if student.user_id:
        login = db.get(User, student.user_id)
        if login:
            accounts.append(login)
    for parent_id in db.scalars(
        select(ParentStudentLink.parent_user_id).where(ParentStudentLink.student_id == student.id)
    ):
        others = db.scalar(
            select(func.count()).where(
                ParentStudentLink.parent_user_id == parent_id,
                ParentStudentLink.student_id != student.id,
            )
        )
        parent = db.get(User, parent_id)
        if others or parent is None:
            plan.parents_kept += 1
        else:
            accounts.append(parent)
    plan.user_ids = [user.id for user in accounts]
    plan.account_logins = [user.login_id for user in accounts]
    mistake_ids = _ids(db, Mistake, student.id)
    plan.counts = {
        "lessons": len(_ids(db, ProgressEntry, student.id)),
        "attendance": len(_ids(db, AttendanceRecord, student.id)),
        "homework": len(_ids(db, Homework, student.id)),
        "mistakes": len(mistake_ids),
        "mistake_checks": db.scalar(
            select(func.count()).where(MistakeCorrection.mistake_id.in_(mistake_ids))
        )
        or 0,
        "revision": len(_ids(db, RevisionItem, student.id)),
        "meeting_links": 1 if db.get(MeetingRoom, student.id) else 0,
        "online_classes": len(_ids(db, MeetingInvitation, student.id)),
        "parent_links": db.scalar(
            select(func.count()).where(ParentStudentLink.student_id == student.id)
        )
        or 0,
        "accounts": len(accounts),
    }
    return plan


def delete_student(db: Session, plan: DeletionPlan) -> dict[str, int]:
    """Delete everything in ``plan`` in foreign-key order, then write one audit entry with
    counts only. The caller commits (or rolls back on error)."""
    student_id = plan.student.id
    users = plan.user_ids
    record_ids = (
        _ids(db, ProgressEntry, student_id)
        + _ids(db, AttendanceRecord, student_id)
        + _ids(db, Homework, student_id)
        + _ids(db, Mistake, student_id)
        + _ids(db, RevisionItem, student_id)
        + _ids(db, MeetingInvitation, student_id)
    )
    about = [student_id, *users, *record_ids]

    removed: dict[str, int] = {}

    def run(name: str, statement: Any) -> None:
        removed[name] = db.execute(statement).rowcount  # type: ignore[attr-defined]

    run(
        "notifications",
        delete(Notification).where(
            or_(Notification.student_id == student_id, Notification.recipient_user_id.in_(users))
        ),
    )
    db.execute(
        update(RevisionItem)
        .where(RevisionItem.student_id == student_id)
        .values(rescheduled_from_id=None)
    )
    run("revision", delete(RevisionItem).where(RevisionItem.student_id == student_id))
    run(
        "online_classes",
        delete(MeetingInvitation).where(MeetingInvitation.student_id == student_id),
    )
    run("meeting_links", delete(MeetingRoom).where(MeetingRoom.student_id == student_id))
    mistakes = select(Mistake.id).where(Mistake.student_id == student_id)
    run(
        "mistake_checks",
        delete(MistakeCorrection).where(MistakeCorrection.mistake_id.in_(mistakes)),
    )
    run("mistakes", delete(Mistake).where(Mistake.student_id == student_id))
    run("homework", delete(Homework).where(Homework.student_id == student_id))
    run("attendance", delete(AttendanceRecord).where(AttendanceRecord.student_id == student_id))
    run("lessons", delete(ProgressEntry).where(ProgressEntry.student_id == student_id))
    run(
        "audit_entries",
        delete(AuditLog).where(
            or_(AuditLog.entity_id.in_(about), AuditLog.actor_user_id.in_(users))
        ),
    )
    run("parent_links", delete(ParentStudentLink).where(ParentStudentLink.student_id == student_id))
    run("students", delete(Student).where(Student.id == student_id))
    db.execute(
        update(RefreshToken).where(RefreshToken.user_id.in_(users)).values(replaced_by_id=None)
    )
    db.execute(delete(RefreshToken).where(RefreshToken.user_id.in_(users)))
    run("accounts", delete(User).where(User.id.in_(users)))
    record_audit(
        db,
        actor_user_id=None,
        action="delete_student_data",
        entity_type="student",
        entity_id=None,
        changes={"removed": removed},
    )
    db.flush()
    return removed
