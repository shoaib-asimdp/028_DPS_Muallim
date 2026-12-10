"""Dashboard (MU-059): ``GET /dashboard`` gives each role its home screen in one request.

- Muallim: class counts and recent work (``student_id`` is not used).
- Parent: a linked child, ``?student_id=`` or the first by name; any other child is 404 (PC5).
- Student: themself; another ``student_id`` is 404.
"""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import ActiveUserDep, DbSession
from app.api.v1 import homework as homework_routes
from app.api.v1 import progress as progress_routes
from app.api.v1 import revision as revision_routes
from app.core.errors import AppError
from app.models import Student, User, UserRole
from app.schemas.attendance import AttendanceSummary
from app.schemas.dashboard import (
    Activity,
    ChildDashboard,
    ChildRef,
    MuallimDashboard,
)
from app.schemas.homework import HomeworkPublic
from app.schemas.progress import ProgressPublic
from app.schemas.revision import RevisionPublic
from app.services import dashboard as service
from app.services import revision as revision_service
from app.services import students as student_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 404, 422)
}


def _child(db: DbSession, user: User, student_id: uuid.UUID | None) -> Student:
    try:
        if student_id is not None:
            return student_service.get_accessible_student(db, user, student_id)
        first = student_service.list_students(db, user, limit=1).items
        if first:
            return first[0]
    except student_service.StudentNotFoundError:
        pass
    raise AppError(404, "NOT_FOUND", "Student not found.")


@router.get("", response_model=MuallimDashboard | ChildDashboard, responses=_ERRORS)
def get_dashboard(
    user: ActiveUserDep,
    db: DbSession,
    student_id: Annotated[
        uuid.UUID | None, Query(description="Parents: which linked child (default: first)")
    ] = None,
    on: Annotated[
        date | None, Query(description="The caller's today; defaults to the server's")
    ] = None,
) -> MuallimDashboard | ChildDashboard:
    day = on or revision_service.today()
    if user.role is UserRole.MUALLIM:
        overview = service.muallim_overview(db, day)
        return MuallimDashboard(
            role="muallim",
            on=day,
            **{key: value for key, value in overview.items() if key != "recent"},
            recent=[Activity(**vars(row)) for row in overview["recent"]],
        )

    student = _child(db, user, student_id)
    data = service.child_overview(db, student, day)
    lessons = data["latest_lessons"]
    lesson_subjects = progress_routes._subjects(db, lessons)
    homework = data["next_homework"]
    homework_subjects = homework_routes._subjects(db, homework)
    revision_views = revision_routes._Views(db, data["next_revision"], user)
    return ChildDashboard(
        role="parent" if user.role is UserRole.PARENT else "student",
        on=day,
        student=ChildRef(id=student.id, full_name=student.full_name, status=student.status),
        latest_lessons=[
            ProgressPublic.model_validate(
                progress_routes.view(entry, lesson_subjects[entry.subject_id], user).model_dump()
            )
            for entry in lessons
        ],
        lessons_last_30=data["lessons_last_30"],
        homework_pending=data["homework_pending"],
        homework_overdue=data["homework_overdue"],
        next_homework=[
            HomeworkPublic.model_validate(
                homework_routes.view(item, homework_subjects, user).model_dump()
            )
            for item in homework
        ],
        mistakes=data["mistakes"],
        attendance_month=AttendanceSummary(**vars(data["attendance_month"])),
        revision_overdue=data["revision_overdue"],
        next_revision=[
            RevisionPublic.model_validate(revision_views(item).model_dump())
            for item in data["next_revision"]
        ],
    )
