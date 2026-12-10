"""Dashboards (MU-059): counts and short lists for the home screens. Read-only.

The Muallim's covers the class (students who have not left). A child's covers one student
the caller may see, and only what parents and students may see (no voided records).
"""

import uuid
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    AttendanceRecord,
    AttendanceStatus,
    AuditLog,
    Homework,
    HomeworkStatus,
    Mistake,
    MistakeSeverity,
    MistakeStatus,
    ProgressEntry,
    RevisionItem,
    RevisionStatus,
    Student,
    StudentStatus,
)
from app.services import attendance as attendance_service
from app.services import homework as homework_service
from app.services import revision as revision_service

RECENT_LIMIT = 8
# Audit rows that count as the Muallim's teaching work, and where their student is found.
ENTITY_MODELS: dict[str, Any] = {
    "progress_entry": ProgressEntry,
    "homework": Homework,
    "mistake": Mistake,
    "revision": RevisionItem,
    "attendance_record": AttendanceRecord,
}


@dataclass(frozen=True)
class ActivityRow:
    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    student_id: uuid.UUID | None
    student_name: str | None
    count: int
    created_at: datetime


def _split(days: list[date], on: date) -> dict[str, int]:
    return {
        "today": sum(1 for day in days if day == on),
        "overdue": sum(1 for day in days if day < on),
    }


def _open_mistakes(db: Session, *conditions: Any) -> dict[str, int]:
    rows = db.execute(
        select(Mistake.severity, func.count())
        .join(Student, Student.id == Mistake.student_id)
        .where(
            Mistake.status != MistakeStatus.CORRECTED,
            Mistake.voided_at.is_(None),
            *conditions,
        )
        .group_by(Mistake.severity)
    ).all()
    counts = dict(rows)
    return {
        "open": sum(counts.values()),
        "open_major": counts.get(MistakeSeverity.MAJOR, 0),
    }


def recent_activity(db: Session, limit: int = RECENT_LIMIT) -> list[ActivityRow]:
    """The latest teaching actions, newest first. Consecutive rows with the same action,
    kind and student (a scheduled week, a marked class) are merged with a count."""
    rows = db.scalars(
        select(AuditLog)
        .where(AuditLog.entity_type.in_(ENTITY_MODELS))
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit * 8)
    ).all()
    student_of: dict[tuple[str, uuid.UUID], uuid.UUID] = {}
    for kind, model in ENTITY_MODELS.items():
        ids = {row.entity_id for row in rows if row.entity_type == kind and row.entity_id}
        if ids:
            for entity_id, student_id in db.execute(
                select(model.id, model.student_id).where(model.id.in_(ids))
            ).all():
                student_of[(kind, entity_id)] = student_id
    names = dict(
        db.execute(
            select(Student.id, Student.full_name).where(Student.id.in_(set(student_of.values())))
        ).all()
    )
    merged: list[ActivityRow] = []
    for row in rows:
        student_id = student_of.get((row.entity_type, row.entity_id)) if row.entity_id else None
        last = merged[-1] if merged else None
        if last is not None and last.action == row.action and last.entity_type == row.entity_type:
            same_student = last.student_id == student_id
            # A scheduled week for one student, or a whole class marked: one line each.
            if same_student or row.entity_type == "attendance_record":
                merged[-1] = replace(
                    last,
                    count=last.count + 1,
                    student_id=last.student_id if same_student else None,
                    student_name=last.student_name if same_student else None,
                )
                continue
        if len(merged) == limit:
            break
        merged.append(
            ActivityRow(
                action=row.action,
                entity_type=row.entity_type,
                entity_id=row.entity_id,
                student_id=student_id,
                student_name=names.get(student_id) if student_id else None,
                count=1,
                created_at=row.created_at,
            )
        )
    return merged


def muallim_overview(db: Session, on: date) -> dict[str, Any]:
    statuses = dict(db.execute(select(Student.status, func.count()).group_by(Student.status)).all())
    register = attendance_service.class_day(db, on)
    marks = [record.status for _, record in register if record is not None]
    return {
        "students": {
            "active": statuses.get(StudentStatus.ACTIVE, 0),
            "paused": statuses.get(StudentStatus.PAUSED, 0),
        },
        "attendance": {
            "expected": len(register),
            "marked": len(marks),
            **{status.value: marks.count(status) for status in AttendanceStatus},
        },
        "homework": _split([item.due_on for item, _ in homework_service.due(db, on)], on),
        "revision": _split([item.scheduled_for for item, _ in revision_service.due(db, on)], on),
        "mistakes": _open_mistakes(db, Student.status != StudentStatus.LEFT),
        "recent": recent_activity(db),
    }


def child_overview(db: Session, student: Student, on: date) -> dict[str, Any]:
    """One student's picture: never voided records (parents and students don't see them)."""
    lessons = select(ProgressEntry).where(
        ProgressEntry.student_id == student.id, ProgressEntry.voided_at.is_(None)
    )
    latest_lessons = db.scalars(
        lessons.order_by(ProgressEntry.entry_date.desc(), ProgressEntry.created_at.desc()).limit(3)
    ).all()
    lessons_last_30 = (
        db.scalar(
            select(func.count()).select_from(
                lessons.where(ProgressEntry.entry_date > on - timedelta(days=30)).subquery()
            )
        )
        or 0
    )
    pending = db.scalars(
        select(Homework)
        .where(
            Homework.student_id == student.id,
            Homework.status == HomeworkStatus.ASSIGNED,
            Homework.voided_at.is_(None),
        )
        .order_by(Homework.due_on, Homework.created_at)
    ).all()
    revision = db.scalars(
        select(RevisionItem)
        .where(
            RevisionItem.student_id == student.id,
            RevisionItem.status == RevisionStatus.PENDING,
        )
        .order_by(RevisionItem.scheduled_for, RevisionItem.created_at)
    ).all()
    first, last = attendance_service.month_bounds(on)
    month = attendance_service.summarise(
        [r.status for r in attendance_service.student_attendance(db, student.id, first, last)]
    )
    return {
        "latest_lessons": list(latest_lessons),
        "lessons_last_30": lessons_last_30,
        "homework_pending": len(pending),
        "homework_overdue": sum(1 for item in pending if item.due_on < on),
        "next_homework": list(pending[:3]),
        "mistakes": _open_mistakes(db, Mistake.student_id == student.id),
        "attendance_month": month,
        "revision_overdue": sum(1 for item in revision if item.scheduled_for < on),
        "next_revision": list(revision[:3]),
    }
