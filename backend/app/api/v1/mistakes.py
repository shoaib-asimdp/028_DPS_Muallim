"""Mistakes and correction checks (MU-056): ``/students/{student_id}/mistakes``.

Writes are Muallim-only. Reads are scoped through the student (404 outside scope) and
mistakes are looked up by mistake id AND student id (PC3).
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import (
    Mistake,
    MistakeCategory,
    MistakeSeverity,
    MistakeStatus,
    Student,
    Subject,
    User,
    UserRole,
)
from app.schemas.mistake import (
    CorrectionCreate,
    CorrectionPublic,
    MistakeCreate,
    MistakeMuallim,
    MistakePage,
    MistakePublic,
    MistakeUpdate,
)
from app.schemas.progress import SubjectRef, VoidRequest
from app.schemas.student import Limit, Offset
from app.services import mistakes as service
from app.services import students as student_service

router = APIRouter(prefix="/students/{student_id}/mistakes", tags=["mistakes"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}
_PUBLIC_FIELDS = tuple(
    field for field in MistakePublic.model_fields if field not in {"subject", "corrections"}
)


def _student(db: DbSession, user: User, student_id: uuid.UUID) -> Student:
    try:
        return student_service.get_accessible_student(db, user, student_id)
    except student_service.StudentNotFoundError:
        raise AppError(404, "NOT_FOUND", "Student not found.") from None


def _mistake(db: DbSession, user: User, student: Student, mistake_id: uuid.UUID) -> Mistake:
    try:
        return service.get_mistake(db, user, student, mistake_id)
    except service.MistakeNotFoundError:
        raise AppError(404, "NOT_FOUND", "Mistake not found.") from None


def _rule_error(problem: service.MistakeRuleError, message: str) -> AppError:
    return AppError(
        422,
        "VALIDATION_ERROR",
        message,
        details=[{"field": field, "issue": issue} for field, issue in problem.problems],
    )


def _subjects(db: DbSession, items: list[Mistake]) -> dict[uuid.UUID, Subject]:
    ids = {item.subject_id for item in items if item.subject_id}
    if not ids:
        return {}
    return {subject.id: subject for subject in db.query(Subject).filter(Subject.id.in_(ids))}


def view(
    item: Mistake,
    subjects: dict[uuid.UUID, Subject],
    viewer: User,
    corrections: list[CorrectionPublic] | None = None,
) -> MistakeMuallim | MistakePublic:
    """The Muallim's view adds who recorded it, the lesson link and void fields (PC7, S5)."""
    values = {field: getattr(item, field) for field in _PUBLIC_FIELDS}
    subject = subjects.get(item.subject_id) if item.subject_id else None
    values["subject"] = (
        SubjectRef(id=subject.id, name=subject.name, kind=subject.kind) if subject else None
    )
    values["corrections"] = corrections
    if viewer.role is UserRole.MUALLIM:
        return MistakeMuallim(
            **values,
            progress_entry_id=item.progress_entry_id,
            recorded_by=item.recorded_by,
            voided_at=item.voided_at,
            void_reason=item.void_reason,
            updated_at=item.updated_at,
        )
    return MistakePublic(**values)


def _detail(db: DbSession, item: Mistake, user: User) -> MistakeMuallim | MistakePublic:
    checks = [
        CorrectionPublic.model_validate(c, from_attributes=True)
        for c in service.corrections(db, item)
    ]
    return view(item, _subjects(db, [item]), user, checks)


def _muallim_detail(db: DbSession, item: Mistake, user: User) -> MistakeMuallim:
    result = _detail(db, item, user)
    assert isinstance(result, MistakeMuallim)  # noqa: S101 - Muallim-only routes
    return result


@router.get("", response_model=MistakePage, responses=_ERRORS)
def list_mistakes(
    student_id: uuid.UUID,
    user: ActiveUserDep,
    db: DbSession,
    status_in: Annotated[
        list[MistakeStatus] | None, Query(alias="status", description="Repeatable")
    ] = None,
    category: MistakeCategory | None = None,
    severity: MistakeSeverity | None = None,
    include_voided: Annotated[
        bool, Query(description="Muallim only; ignored for parents and students")
    ] = False,
    limit: Annotated[Limit, Query()] = 20,
    offset: Annotated[Offset, Query()] = 0,
) -> MistakePage:
    """The student's mistakes, most recently noticed first (without the check history)."""
    student = _student(db, user, student_id)
    page = service.list_mistakes(
        db,
        user,
        student,
        statuses=status_in,
        category=category,
        severity=severity,
        include_voided=include_voided,
        limit=limit,
        offset=offset,
    )
    subjects = _subjects(db, page.items)
    items = [view(item, subjects, user) for item in page.items]
    return MistakePage.model_construct(items=items, total=page.total, limit=limit, offset=offset)


@router.post(
    "", response_model=MistakeMuallim, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def record_mistake(
    student_id: uuid.UUID, body: MistakeCreate, user: MuallimDep, db: DbSession
) -> MistakeMuallim:
    """Record a mistake: what, where (optional), how serious, optionally from a lesson."""
    student = _student(db, user, student_id)
    try:
        item = service.record(db, user, student, body.model_dump())
    except service.MistakeRuleError as problem:
        raise _rule_error(problem, "The mistake could not be recorded.") from None
    db.commit()
    return _muallim_detail(db, item, user)


@router.get("/{mistake_id}", response_model=MistakeMuallim | MistakePublic, responses=_ERRORS)
def get_mistake(
    student_id: uuid.UUID, mistake_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> MistakeMuallim | MistakePublic:
    """One mistake with its correction history, newest first."""
    student = _student(db, user, student_id)
    return _detail(db, _mistake(db, user, student, mistake_id), user)


@router.patch("/{mistake_id}", response_model=MistakeMuallim, responses=_ERRORS)
def update_mistake(
    student_id: uuid.UUID,
    mistake_id: uuid.UUID,
    body: MistakeUpdate,
    user: MuallimDep,
    db: DbSession,
) -> MistakeMuallim:
    """Edit what, where and how serious (audited). The status changes only through checks."""
    student = _student(db, user, student_id)
    item = _mistake(db, user, student, mistake_id)
    try:
        item = service.update(
            db, user, student, item, body.model_dump(include=body.model_fields_set)
        )
    except service.MistakeRuleError as problem:
        raise _rule_error(problem, "The mistake could not be updated.") from None
    db.commit()
    return _muallim_detail(db, item, user)


@router.post(
    "/{mistake_id}/corrections",
    response_model=MistakeMuallim,
    status_code=status.HTTP_201_CREATED,
    responses=_ERRORS,
)
def add_correction_check(
    student_id: uuid.UUID,
    mistake_id: uuid.UUID,
    body: CorrectionCreate,
    user: MuallimDep,
    db: DbSession,
) -> MistakeMuallim:
    """Add a check; the mistake's status follows the latest check, in the same transaction."""
    student = _student(db, user, student_id)
    item = _mistake(db, user, student, mistake_id)
    try:
        service.add_check(db, user, item, body.model_dump())
    except service.MistakeRuleError as problem:
        raise _rule_error(problem, "The check could not be recorded.") from None
    db.commit()
    return _muallim_detail(db, item, user)


@router.post("/{mistake_id}/void", response_model=MistakeMuallim, responses=_ERRORS)
def void_mistake(
    student_id: uuid.UUID,
    mistake_id: uuid.UUID,
    body: VoidRequest,
    user: MuallimDep,
    db: DbSession,
) -> MistakeMuallim:
    """Void a wrong mistake with a reason; parents and students no longer see it."""
    student = _student(db, user, student_id)
    item = _mistake(db, user, student, mistake_id)
    try:
        item = service.void(db, user, item, reason=body.reason)
    except service.AlreadyVoidedError:
        raise AppError(409, "CONFLICT", "This mistake is already voided.") from None
    db.commit()
    return _muallim_detail(db, item, user)
