"""Attendance (MU-054): one record per student per day. Never commits.

Marks for a day are checked as a whole before anything is written, so one bad row saves
nothing (V9). Records are updated in place (never deleted) and every change is audited.
"""

import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import AttendanceRecord, AttendanceStatus, Student, StudentStatus, User
from app.services import notifications
from app.services.audit import record_audit


class AttendanceRuleError(Exception):
    """``problems`` lists (field, issue) pairs, fields like ``records.2.student_id``."""

    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(issue for _, issue in problems))
        self.problems = problems


@dataclass(frozen=True)
class Summary:
    present: int
    absent: int
    late: int
    excused: int
    marked: int
    rate: int | None


def check_day(day: date) -> None:
    # One day of slack: the Muallim's local date can be ahead of UTC.
    if day > datetime.now(UTC).date() + timedelta(days=1):
        raise AttendanceRuleError([("date", "Attendance cannot be marked for a future day.")])


def class_day(db: Session, day: date) -> list[tuple[Student, AttendanceRecord | None]]:
    """Active students, plus anyone already marked that day, sorted by name."""
    rows = db.execute(
        select(Student, AttendanceRecord)
        .outerjoin(
            AttendanceRecord,
            (AttendanceRecord.student_id == Student.id) & (AttendanceRecord.attendance_date == day),
        )
        .where(or_(Student.status == StudentStatus.ACTIVE, AttendanceRecord.id.is_not(None)))
        .order_by(func.lower(Student.full_name), Student.id)
    ).all()
    return [(student, record) for student, record in rows]


def mark_day(
    db: Session, actor: User, day: date, marks: list[dict[str, Any]]
) -> list[AttendanceRecord]:
    """Upsert the day's marks. Same marks twice change nothing (idempotent)."""
    check_day(day)
    problems: list[tuple[str, str]] = []
    ids = [mark["student_id"] for mark in marks]
    repeated = {sid for sid, count in Counter(ids).items() if count > 1}
    students = {s.id: s for s in db.scalars(select(Student).where(Student.id.in_(ids)))}
    for index, student_id in enumerate(ids):
        field = f"records.{index}.student_id"
        student = students.get(student_id)
        if student_id in repeated:
            problems.append((field, "This student is listed more than once."))
        elif student is None:
            problems.append((field, "Student not found."))
        elif student.status is StudentStatus.LEFT:
            problems.append((field, f"{student.full_name} is archived."))
    if problems:
        raise AttendanceRuleError(problems)

    existing = {
        record.student_id: record
        for record in db.scalars(
            select(AttendanceRecord)
            .where(AttendanceRecord.attendance_date == day, AttendanceRecord.student_id.in_(ids))
            .with_for_update()
        )
    }
    saved = []
    for mark in marks:
        record = existing.get(mark["student_id"])
        was_absent = record is not None and record.status is AttendanceStatus.ABSENT
        after = {"status": mark["status"].value, "remarks": mark.get("remarks")}
        if record is None:
            record = AttendanceRecord(
                student_id=mark["student_id"],
                attendance_date=day,
                status=mark["status"],
                remarks=mark.get("remarks"),
                recorded_by=actor.id,
            )
            db.add(record)
            db.flush()
            changes: dict[str, Any] | None = {"after": {"date": day.isoformat(), **after}}
            action = "create"
        else:
            before = {"status": record.status.value, "remarks": record.remarks}
            changed = [key for key in after if after[key] != before[key]]
            record.status = mark["status"]
            record.remarks = mark.get("remarks")
            record.recorded_by = actor.id if changed else record.recorded_by
            changes = (
                {
                    "before": {key: before[key] for key in changed},
                    "after": {key: after[key] for key in changed},
                }
                if changed
                else None
            )
            action = "update"
        if changes:
            record_audit(
                db,
                actor_user_id=actor.id,
                action=action,
                entity_type="attendance_record",
                entity_id=record.id,
                changes=changes,
            )
        if mark["status"] is AttendanceStatus.ABSENT and not was_absent:
            notifications.absence_recorded(db, students[mark["student_id"]], record)
        saved.append(record)
    db.flush()
    return saved


def summarise(statuses: list[AttendanceStatus]) -> Summary:
    counts = Counter(statuses)
    marked = len(statuses)
    attended = counts[AttendanceStatus.PRESENT] + counts[AttendanceStatus.LATE]
    return Summary(
        present=counts[AttendanceStatus.PRESENT],
        absent=counts[AttendanceStatus.ABSENT],
        late=counts[AttendanceStatus.LATE],
        excused=counts[AttendanceStatus.EXCUSED],
        marked=marked,
        rate=round(attended * 100 / marked) if marked else None,
    )


def month_bounds(today: date) -> tuple[date, date]:
    first = today.replace(day=1)
    next_month = (first + timedelta(days=32)).replace(day=1)
    return first, next_month - timedelta(days=1)


def student_attendance(
    db: Session, student_id: uuid.UUID, date_from: date, date_to: date
) -> list[AttendanceRecord]:
    return list(
        db.scalars(
            select(AttendanceRecord)
            .where(
                AttendanceRecord.student_id == student_id,
                AttendanceRecord.attendance_date.between(date_from, date_to),
            )
            .order_by(AttendanceRecord.attendance_date)
        )
    )
