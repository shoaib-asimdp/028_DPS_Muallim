"""Report schemas (MU-060). Figures only: no record text, no private fields."""

import uuid
from datetime import date

from pydantic import Field

from app.models import LessonType, StudentStatus
from app.schemas.attendance import AttendanceSummary
from app.schemas.base import APIModel
from app.schemas.progress import SubjectRef

Percent = int | None


class LessonGroup(APIModel):
    count: int
    average_rating: float | None


class TypeGroup(LessonGroup):
    lesson_type: LessonType


class SubjectGroup(LessonGroup):
    subject: SubjectRef


class LessonReport(APIModel):
    total: int
    average_rating: float | None
    completed: int
    partial: int
    repeat: int
    by_type: list[TypeGroup]
    by_subject: list[SubjectGroup]


class HomeworkReport(APIModel):
    """Homework due in the period."""

    completed: int
    incomplete: int
    excused: int
    assigned: int = Field(description="Not reviewed yet")
    completion_rate: Percent = Field(description="Completed of completed and incomplete")


class MistakeReport(APIModel):
    noticed: int
    noticed_major: int
    corrected: int = Field(description="Corrected during the period")
    still_open: int = Field(description="Noticed in the period and not corrected yet")


class RevisionReport(APIModel):
    """Revision scheduled in the period."""

    done: int
    missed: int
    cancelled: int
    pending: int
    moved: int = Field(description="Rescheduled to another day")
    completion_rate: Percent = Field(description="Done of done and missed")


class StudentReport(APIModel):
    student_id: uuid.UUID
    full_name: str
    date_from: date
    date_to: date
    lessons: LessonReport
    homework: HomeworkReport
    mistakes: MistakeReport
    attendance: AttendanceSummary
    revision: RevisionReport


class ClassRow(APIModel):
    student_id: uuid.UUID
    full_name: str
    status: StudentStatus
    lessons: int
    average_rating: float | None
    homework_rate: Percent
    homework_reviewed: int
    mistakes_open: int
    attendance_rate: Percent
    attendance_marked: int
    revision_rate: Percent
    revision_counted: int


class ClassReport(APIModel):
    date_from: date
    date_to: date
    students: list[ClassRow]
