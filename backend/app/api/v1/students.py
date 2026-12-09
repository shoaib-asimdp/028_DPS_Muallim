"""Student records (MU-010, MU-011, MU-012). Writes are Muallim-only; reads are scoped."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import Student, User, UserRole
from app.schemas.student import (
    Limit,
    Offset,
    StatusFilter,
    StudentCreate,
    StudentMuallim,
    StudentPage,
    StudentPublic,
    StudentUpdate,
)
from app.services import students as service

router = APIRouter(prefix="/students", tags=["students"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 422)
}


def _not_found() -> AppError:
    return AppError(404, "NOT_FOUND", "Student not found.")


def _muallim_view(student: Student) -> StudentMuallim:
    return StudentMuallim(
        id=student.id,
        full_name=student.full_name,
        enrolled_on=student.enrolled_on,
        status=student.status,
        left_on=student.left_on,
        muallim_notes=student.muallim_notes,
        has_login=service.has_login(student),
        created_at=student.created_at,
        updated_at=student.updated_at,
    )


def _out(student: Student, viewer: User) -> StudentMuallim | StudentPublic:
    """The Muallim's view includes private notes; everyone else gets the public view."""
    if viewer.role is UserRole.MUALLIM:
        return _muallim_view(student)
    return StudentPublic(
        id=student.id,
        full_name=student.full_name,
        enrolled_on=student.enrolled_on,
        status=student.status,
        left_on=student.left_on,
    )


@router.get("", response_model=StudentPage, responses=_ERRORS)
def list_students(
    user: ActiveUserDep,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=120, description="Part of the name")] = None,
    status_: Annotated[
        StatusFilter | None,
        Query(
            alias="status",
            description="current = active + paused (the Muallim's default); all includes "
            "archived (the default for parents and students)",
        ),
    ] = None,
    limit: Annotated[Limit, Query()] = 20,
    offset: Annotated[Offset, Query()] = 0,
) -> StudentPage:
    """Students you may see: all (Muallim), linked children (parent) or yourself (student)."""
    page = service.list_students(db, user, q=q, status=status_, limit=limit, offset=offset)
    items = [_out(student, user) for student in page.items]
    return StudentPage.model_construct(items=items, total=page.total, limit=limit, offset=offset)


@router.post(
    "", response_model=StudentMuallim, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def create_student(body: StudentCreate, user: MuallimDep, db: DbSession) -> StudentMuallim:
    """Add a student (Muallim only). Logins for students come with MU-015."""
    student = service.create_student(
        db,
        user,
        full_name=body.full_name,
        enrolled_on=body.enrolled_on,
        muallim_notes=body.muallim_notes,
    )
    db.commit()
    return _muallim_view(student)


@router.get("/{student_id}", response_model=StudentMuallim | StudentPublic, responses=_ERRORS)
def get_student(
    student_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> StudentMuallim | StudentPublic:
    """One student; 404 if it does not exist or is not yours to see."""
    try:
        student = service.get_accessible_student(db, user, student_id)
    except service.StudentNotFoundError:
        raise _not_found() from None
    return _out(student, user)


@router.patch("/{student_id}", response_model=StudentMuallim, responses=_ERRORS)
def update_student(
    student_id: uuid.UUID, body: StudentUpdate, user: MuallimDep, db: DbSession
) -> StudentMuallim:
    """Edit details or archive (``status=left`` with ``left_on``). Students are never deleted."""
    try:
        student = service.get_accessible_student(db, user, student_id)
        student = service.update_student(
            db, user, student, body.model_dump(include=body.model_fields_set)
        )
    except service.StudentNotFoundError:
        raise _not_found() from None
    except service.StudentRuleError as problem:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The student could not be updated.",
            details=[{"field": problem.field, "issue": problem.issue}],
        ) from None
    db.commit()
    return _muallim_view(student)
