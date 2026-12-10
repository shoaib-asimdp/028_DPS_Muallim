"""Reports (MU-060): a student's progress over a period, and the class table.

- ``GET /students/{id}/report``: the Muallim, a linked parent or the student; else 404.
- ``GET /reports/class``: Muallim only (P3).
"""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import HomeworkStatus, LessonOutcome, LessonType, RevisionStatus
from app.schemas.attendance import AttendanceSummary
from app.schemas.progress import SubjectRef
from app.schemas.report import (
    ClassReport,
    ClassRow,
    HomeworkReport,
    LessonReport,
    MistakeReport,
    RevisionReport,
    StudentReport,
    SubjectGroup,
    TypeGroup,
)
from app.services import attendance as attendance_service
from app.services import reports as service
from app.services import revision as revision_service
from app.services import students as student_service

router = APIRouter(tags=["reports"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 422)
}

From = Annotated[date | None, Query(alias="from", description="Default: first of this month")]
To = Annotated[date | None, Query(alias="to", description="Default: end of this month")]


def _period(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    first, last = attendance_service.month_bounds(revision_service.today())
    start, end = date_from or first, date_to or last
    try:
        service.check_period(start, end)
    except service.ReportRangeError:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Choose a range of at most one year, ending after it starts.",
            details=[{"field": "to", "issue": "Invalid date range."}],
        ) from None
    return start, end


@router.get("/students/{student_id}/report", response_model=StudentReport, responses=_ERRORS)
def student_report(
    student_id: uuid.UUID,
    user: ActiveUserDep,
    db: DbSession,
    date_from: From = None,
    date_to: To = None,
) -> StudentReport:
    try:
        student = student_service.get_accessible_student(db, user, student_id)
    except student_service.StudentNotFoundError:
        raise AppError(404, "NOT_FOUND", "Student not found.") from None
    start, end = _period(date_from, date_to)
    report = service.figures(db, [student.id], start, end)[student.id]
    subjects = service.subjects(db, report)
    lessons = report.lessons
    homework = report.homework
    revision = report.revision
    return StudentReport(
        student_id=student.id,
        full_name=student.full_name,
        date_from=start,
        date_to=end,
        lessons=LessonReport(
            total=lessons.total.count,
            average_rating=lessons.total.average_rating,
            completed=lessons.outcomes[LessonOutcome.COMPLETED],
            partial=lessons.outcomes[LessonOutcome.PARTIAL],
            repeat=lessons.outcomes[LessonOutcome.REPEAT],
            by_type=[
                TypeGroup(lesson_type=kind, count=tally.count, average_rating=tally.average_rating)
                for kind in LessonType
                if (tally := lessons.by_type.get(kind)) is not None
            ],
            by_subject=[
                SubjectGroup(
                    subject=SubjectRef(id=subject.id, name=subject.name, kind=subject.kind),
                    count=lessons.by_subject[subject.id].count,
                    average_rating=lessons.by_subject[subject.id].average_rating,
                )
                for subject in sorted(
                    subjects.values(), key=lambda subject: (subject.sort_order, subject.name)
                )
            ],
        ),
        homework=HomeworkReport(
            completed=homework.counts[HomeworkStatus.COMPLETED],
            incomplete=homework.counts[HomeworkStatus.INCOMPLETE],
            excused=homework.counts[HomeworkStatus.EXCUSED],
            assigned=homework.counts[HomeworkStatus.ASSIGNED],
            completion_rate=homework.completion_rate,
        ),
        mistakes=MistakeReport(**vars(report.mistakes)),
        attendance=AttendanceSummary(**vars(report.attendance_summary)),
        revision=RevisionReport(
            done=revision.counts[RevisionStatus.DONE],
            missed=revision.counts[RevisionStatus.MISSED],
            cancelled=revision.counts[RevisionStatus.CANCELLED],
            pending=revision.counts[RevisionStatus.PENDING],
            moved=revision.moved,
            completion_rate=revision.completion_rate,
        ),
    )


@router.get("/reports/class", response_model=ClassReport, responses=_ERRORS)
def class_report(
    _: MuallimDep, db: DbSession, date_from: From = None, date_to: To = None
) -> ClassReport:
    start, end = _period(date_from, date_to)
    students = service.class_students(db)
    reports = service.figures(db, [student.id for student in students], start, end)
    rows = []
    for student in students:
        report = reports[student.id]
        attendance = report.attendance_summary
        homework = report.homework.counts
        revision = report.revision.counts
        rows.append(
            ClassRow(
                student_id=student.id,
                full_name=student.full_name,
                status=student.status,
                lessons=report.lessons.total.count,
                average_rating=report.lessons.total.average_rating,
                homework_rate=report.homework.completion_rate,
                homework_reviewed=homework[HomeworkStatus.COMPLETED]
                + homework[HomeworkStatus.INCOMPLETE],
                mistakes_open=report.mistakes.still_open,
                attendance_rate=attendance.rate,
                attendance_marked=attendance.marked,
                revision_rate=report.revision.completion_rate,
                revision_counted=revision[RevisionStatus.DONE] + revision[RevisionStatus.MISSED],
            )
        )
    return ClassReport(date_from=start, date_to=end, students=rows)
