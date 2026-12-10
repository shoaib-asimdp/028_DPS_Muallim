"""Dashboard schemas (MU-059): one payload per role, told apart by ``role``."""

import uuid
from datetime import date, datetime
from typing import Literal

from app.models import StudentStatus
from app.schemas.attendance import AttendanceSummary
from app.schemas.base import APIModel
from app.schemas.homework import HomeworkPublic
from app.schemas.progress import ProgressPublic
from app.schemas.revision import RevisionPublic


class StudentCounts(APIModel):
    active: int
    paused: int


class AttendanceToday(APIModel):
    """The day's class register: active students plus anyone marked that day."""

    expected: int
    marked: int
    present: int
    absent: int
    late: int
    excused: int


class DueCounts(APIModel):
    today: int
    overdue: int


class MistakeCounts(APIModel):
    open: int
    open_major: int


class Activity(APIModel):
    """Recent work: one row per action, with consecutive repeats for one student merged."""

    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    student_id: uuid.UUID | None
    student_name: str | None
    count: int
    created_at: datetime


class MuallimDashboard(APIModel):
    role: Literal["muallim"]
    on: date
    students: StudentCounts
    attendance: AttendanceToday
    homework: DueCounts
    revision: DueCounts
    mistakes: MistakeCounts
    recent: list[Activity]


class ChildRef(APIModel):
    id: uuid.UUID
    full_name: str
    status: StudentStatus


class ChildDashboard(APIModel):
    """A parent's chosen child, or the student themself. No private fields."""

    role: Literal["parent", "student"]
    on: date
    student: ChildRef
    latest_lessons: list[ProgressPublic]
    lessons_last_30: int
    homework_pending: int
    homework_overdue: int
    next_homework: list[HomeworkPublic]
    mistakes: MistakeCounts
    attendance_month: AttendanceSummary
    revision_overdue: int
    next_revision: list[RevisionPublic]
