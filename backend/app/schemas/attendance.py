"""Attendance schemas (MU-054)."""

import uuid
from datetime import date
from typing import Annotated

from pydantic import BeforeValidator, Field, StringConstraints

from app.models import AttendanceStatus, StudentStatus
from app.schemas.base import APIModel
from app.schemas.progress import ProgressCreate
from app.schemas.student import _blank_to_none

AttendanceRemarks = Annotated[
    Annotated[str, StringConstraints(max_length=300)] | None, BeforeValidator(_blank_to_none)
]


class AttendanceMark(APIModel):
    student_id: uuid.UUID
    status: AttendanceStatus
    remarks: AttendanceRemarks = None


class AttendanceUpdate(APIModel):
    """Marks for one day; all are saved together or none are (V9)."""

    records: Annotated[list[AttendanceMark], Field(min_length=1, max_length=200)]


class ClassAttendanceRow(APIModel):
    student_id: uuid.UUID
    full_name: str
    student_status: StudentStatus
    status: AttendanceStatus | None = Field(description="null = not marked yet")
    remarks: str | None


class ClassAttendance(APIModel):
    date: date
    students: list[ClassAttendanceRow]


class AttendanceDay(APIModel):
    date: date
    status: AttendanceStatus
    remarks: str | None


class AttendanceSummary(APIModel):
    present: int
    absent: int
    late: int
    excused: int
    marked: int
    rate: int | None = Field(description="Present and late as a percentage of marked days")


class StudentAttendance(APIModel):
    student_id: uuid.UUID
    date_from: date
    date_to: date
    days: list[AttendanceDay]
    summary: AttendanceSummary


class BulkProgressRow(ProgressCreate):
    student_id: uuid.UUID
    # Made on the phone (MU-064), so a save sent again after a lost reply is recognised
    # instead of recorded twice.
    id: uuid.UUID | None = None


class BulkProgress(APIModel):
    """Lessons for several students; all are saved together or none are."""

    entries: Annotated[list[BulkProgressRow], Field(min_length=1, max_length=100)]
