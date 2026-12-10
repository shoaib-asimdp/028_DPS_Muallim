"""Attendance (MU-054): class marks for a day (Muallim) and a student's month (scoped)."""

import uuid
from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.schemas.attendance import (
    AttendanceDay,
    AttendanceSummary,
    AttendanceUpdate,
    ClassAttendance,
    ClassAttendanceRow,
    StudentAttendance,
)
from app.services import attendance as service
from app.services import students as student_service

router = APIRouter(tags=["attendance"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 422)
}
DayParam = Annotated[date, Query(alias="date", description="YYYY-MM-DD")]


def _class(db: DbSession, day: date) -> ClassAttendance:
    return ClassAttendance(
        date=day,
        students=[
            ClassAttendanceRow(
                student_id=student.id,
                full_name=student.full_name,
                student_status=student.status,
                status=record.status if record else None,
                remarks=record.remarks if record else None,
            )
            for student, record in service.class_day(db, day)
        ],
    )


@router.get("/attendance", response_model=ClassAttendance, responses=_ERRORS)
def get_class_attendance(day: DayParam, user: MuallimDep, db: DbSession) -> ClassAttendance:
    """Active students (and anyone already marked) with that day's status, or null."""
    return _class(db, day)


@router.put("/attendance", response_model=ClassAttendance, responses=_ERRORS)
def mark_attendance(
    day: DayParam, body: AttendanceUpdate, user: MuallimDep, db: DbSession
) -> ClassAttendance:
    """Save the day's marks together: one invalid row saves nothing (V9). Idempotent."""
    try:
        service.mark_day(db, user, day, [mark.model_dump() for mark in body.records])
    except service.AttendanceRuleError as problem:
        db.rollback()
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The attendance could not be saved.",
            details=[{"field": field, "issue": issue} for field, issue in problem.problems],
        ) from None
    db.commit()
    return _class(db, day)


@router.get(
    "/students/{student_id}/attendance", response_model=StudentAttendance, responses=_ERRORS
)
def get_student_attendance(
    student_id: uuid.UUID,
    user: ActiveUserDep,
    db: DbSession,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
) -> StudentAttendance:
    """A student's attendance and counts; defaults to the current month."""
    try:
        student = student_service.get_accessible_student(db, user, student_id)
    except student_service.StudentNotFoundError:
        raise AppError(404, "NOT_FOUND", "Student not found.") from None
    first, last = service.month_bounds(datetime.now(UTC).date())
    start, end = date_from or first, date_to or last
    if end < start or (end - start).days > 366:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Choose a range of at most one year, ending after it starts.",
            details=[{"field": "to", "issue": "Invalid date range."}],
        )
    records = service.student_attendance(db, student.id, start, end)
    summary = service.summarise([record.status for record in records])
    return StudentAttendance(
        student_id=student.id,
        date_from=start,
        date_to=end,
        days=[
            AttendanceDay(date=r.attendance_date, status=r.status, remarks=r.remarks)
            for r in records
        ],
        summary=AttendanceSummary(**summary.__dict__),
    )
