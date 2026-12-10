"""Subjects (MU-017) and the Qur'an surah reference list."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import UserRole
from app.schemas.subject import SubjectCreate, SubjectOut, SubjectUpdate, SurahOut
from app.services import subjects as service

router = APIRouter(tags=["subjects"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}


def _duplicate() -> AppError:
    return AppError(409, "CONFLICT", "A subject with this name already exists.")


@router.get("/subjects", response_model=list[SubjectOut], responses=_ERRORS)
def list_subjects(
    user: ActiveUserDep,
    db: DbSession,
    include_inactive: Annotated[
        bool, Query(description="Muallim only; ignored for other roles")
    ] = False,
) -> list[SubjectOut]:
    """Active subjects in teaching order (the Muallim can include deactivated ones)."""
    show_inactive = include_inactive and user.role is UserRole.MUALLIM
    return [
        SubjectOut.model_validate(subject, from_attributes=True)
        for subject in service.list_subjects(db, include_inactive=show_inactive)
    ]


@router.post(
    "/subjects", response_model=SubjectOut, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def create_subject(body: SubjectCreate, user: MuallimDep, db: DbSession) -> SubjectOut:
    try:
        subject = service.create_subject(
            db, user, name=body.name, kind=body.kind, sort_order=body.sort_order
        )
    except service.DuplicateSubjectError:
        raise _duplicate() from None
    db.commit()
    return SubjectOut.model_validate(subject, from_attributes=True)


@router.patch("/subjects/{subject_id}", response_model=SubjectOut, responses=_ERRORS)
def update_subject(
    subject_id: uuid.UUID, body: SubjectUpdate, user: MuallimDep, db: DbSession
) -> SubjectOut:
    """Rename, reorder, change kind or deactivate. Subjects are never deleted."""
    try:
        subject = service.get_subject(db, subject_id)
        subject = service.update_subject(
            db, user, subject, body.model_dump(include=body.model_fields_set)
        )
    except service.SubjectNotFoundError:
        raise AppError(404, "NOT_FOUND", "Subject not found.") from None
    except service.DuplicateSubjectError:
        raise _duplicate() from None
    db.commit()
    return SubjectOut.model_validate(subject, from_attributes=True)


@router.get("/quran/surahs", response_model=list[SurahOut], responses=_ERRORS)
def list_surahs(user: ActiveUserDep, db: DbSession) -> list[SurahOut]:
    """All 114 surahs with their ayah counts (reference data; safe to cache)."""
    return [
        SurahOut.model_validate(surah, from_attributes=True) for surah in service.list_surahs(db)
    ]
