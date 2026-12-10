"""Homework (MU-055): ``/students/{student_id}/homework`` plus the class-wide
``POST /homework`` (several students) and ``GET /homework/due`` (Muallim).

Writes are Muallim-only. Reads are scoped through the student (404 outside scope) and items
are looked up by homework id AND student id (PC3).
"""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status
from sqlalchemy.orm import object_session

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import Homework, HomeworkStatus, Student, Subject, User, UserRole
from app.schemas.homework import (
    HomeworkAssign,
    HomeworkAssigned,
    HomeworkCreate,
    HomeworkDue,
    HomeworkMuallim,
    HomeworkPage,
    HomeworkPublic,
    HomeworkUpdate,
)
from app.schemas.progress import SubjectRef, VoidRequest
from app.schemas.student import Limit, Offset
from app.services import homework as service
from app.services import students as student_service

router = APIRouter(prefix="/students/{student_id}/homework", tags=["homework"])
class_router = APIRouter(prefix="/homework", tags=["homework"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}
_PUBLIC_FIELDS = tuple(field for field in HomeworkPublic.model_fields if field != "subject")


def _student(db: DbSession, user: User, student_id: uuid.UUID) -> Student:
    try:
        return student_service.get_accessible_student(db, user, student_id)
    except student_service.StudentNotFoundError:
        raise AppError(404, "NOT_FOUND", "Student not found.") from None


def _item(db: DbSession, user: User, student: Student, homework_id: uuid.UUID) -> Homework:
    try:
        return service.get_item(db, user, student, homework_id)
    except service.HomeworkNotFoundError:
        raise AppError(404, "NOT_FOUND", "Homework not found.") from None


def _rule_error(problem: service.HomeworkRuleError, message: str) -> AppError:
    return AppError(
        422,
        "VALIDATION_ERROR",
        message,
        details=[{"field": field, "issue": issue} for field, issue in problem.problems],
    )


def _subjects(db: DbSession, items: list[Homework]) -> dict[uuid.UUID, Subject]:
    ids = {item.subject_id for item in items if item.subject_id}
    if not ids:
        return {}
    return {subject.id: subject for subject in db.query(Subject).filter(Subject.id.in_(ids))}


def view(
    item: Homework, subjects: dict[uuid.UUID, Subject], viewer: User
) -> HomeworkMuallim | HomeworkPublic:
    """The Muallim's view adds who assigned it and the void fields (PC7, S5)."""
    values = {field: getattr(item, field) for field in _PUBLIC_FIELDS}
    subject = subjects.get(item.subject_id) if item.subject_id else None
    values["subject"] = (
        SubjectRef(id=subject.id, name=subject.name, kind=subject.kind) if subject else None
    )
    if viewer.role is UserRole.MUALLIM:
        session = object_session(item)
        seen_by = session.get(User, item.seen_by) if session and item.seen_by else None
        return HomeworkMuallim(
            **values,
            seen_by_name=seen_by.full_name if seen_by else None,
            recorded_by=item.recorded_by,
            voided_at=item.voided_at,
            void_reason=item.void_reason,
            updated_at=item.updated_at,
        )
    return HomeworkPublic(**values)


def _muallim_view(db: DbSession, item: Homework, user: User) -> HomeworkMuallim:
    result = view(item, _subjects(db, [item]), user)
    assert isinstance(result, HomeworkMuallim)  # noqa: S101 - Muallim-only routes
    return result


@router.get("", response_model=HomeworkPage, responses=_ERRORS)
def list_homework(
    student_id: uuid.UUID,
    user: ActiveUserDep,
    db: DbSession,
    status_in: Annotated[
        list[HomeworkStatus] | None, Query(alias="status", description="Repeatable")
    ] = None,
    include_voided: Annotated[
        bool, Query(description="Muallim only; ignored for parents and students")
    ] = False,
    limit: Annotated[Limit, Query()] = 20,
    offset: Annotated[Offset, Query()] = 0,
) -> HomeworkPage:
    """The student's homework, latest due date first."""
    student = _student(db, user, student_id)
    page = service.list_items(
        db,
        user,
        student,
        statuses=status_in,
        include_voided=include_voided,
        limit=limit,
        offset=offset,
    )
    subjects = _subjects(db, page.items)
    items = [view(item, subjects, user) for item in page.items]
    return HomeworkPage.model_construct(items=items, total=page.total, limit=limit, offset=offset)


@router.post(
    "", response_model=HomeworkMuallim, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def assign_homework(
    student_id: uuid.UUID, body: HomeworkCreate, user: MuallimDep, db: DbSession
) -> HomeworkMuallim:
    """Assign homework to one student."""
    student = _student(db, user, student_id)
    try:
        item = service.assign(db, user, student, body.model_dump())
    except service.HomeworkRuleError as problem:
        raise _rule_error(problem, "The homework could not be assigned.") from None
    db.commit()
    return _muallim_view(db, item, user)


@router.get("/{homework_id}", response_model=HomeworkMuallim | HomeworkPublic, responses=_ERRORS)
def get_homework(
    student_id: uuid.UUID, homework_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> HomeworkMuallim | HomeworkPublic:
    student = _student(db, user, student_id)
    item = _item(db, user, student, homework_id)
    return view(item, _subjects(db, [item]), user)


@router.patch("/{homework_id}", response_model=HomeworkMuallim, responses=_ERRORS)
def update_homework(
    student_id: uuid.UUID,
    homework_id: uuid.UUID,
    body: HomeworkUpdate,
    user: MuallimDep,
    db: DbSession,
) -> HomeworkMuallim:
    """Edit or review (audited). Reviewed homework cannot go back to assigned (409)."""
    student = _student(db, user, student_id)
    item = _item(db, user, student, homework_id)
    try:
        item = service.update(db, user, item, body.model_dump(include=body.model_fields_set))
    except service.HomeworkRuleError as problem:
        raise _rule_error(problem, "The homework could not be updated.") from None
    except service.ReopenError:
        raise AppError(
            409, "CONFLICT", "Reviewed homework cannot be set back to assigned."
        ) from None
    db.commit()
    return _muallim_view(db, item, user)


@router.post("/{homework_id}/void", response_model=HomeworkMuallim, responses=_ERRORS)
def void_homework(
    student_id: uuid.UUID,
    homework_id: uuid.UUID,
    body: VoidRequest,
    user: MuallimDep,
    db: DbSession,
) -> HomeworkMuallim:
    """Void wrong homework with a reason; parents and students no longer see it."""
    student = _student(db, user, student_id)
    item = _item(db, user, student, homework_id)
    try:
        item = service.void(db, user, item, reason=body.reason)
    except service.AlreadyVoidedError:
        raise AppError(409, "CONFLICT", "This homework is already voided.") from None
    db.commit()
    return _muallim_view(db, item, user)


@router.post("/{homework_id}/seen", response_model=HomeworkPublic, responses=_ERRORS)
def mark_homework_seen(
    student_id: uuid.UUID, homework_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> HomeworkPublic:
    """A linked parent marks homework as seen (MU-065). The first time is kept; marking it
    again changes nothing. This is the only record a parent writes; students cannot."""
    if user.role is not UserRole.PARENT:
        raise AppError(403, "FORBIDDEN", "Only a parent can mark homework as seen.")
    student = _student(db, user, student_id)
    item = _item(db, user, student, homework_id)
    item = service.mark_seen(db, user, item)
    db.commit()
    result = view(item, _subjects(db, [item]), user)
    assert isinstance(result, HomeworkPublic)  # noqa: S101 - parents get the public view
    return result


@class_router.post(
    "", response_model=HomeworkAssigned, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def assign_homework_to_many(
    body: HomeworkAssign, user: MuallimDep, db: DbSession
) -> HomeworkAssigned:
    """The same homework for several students. One problem assigns nothing; student problems
    are named ``student_ids.<n>``."""
    students: list[Student | None] = []
    for student_id in body.student_ids:
        try:
            students.append(student_service.get_accessible_student(db, user, student_id))
        except student_service.StudentNotFoundError:
            students.append(None)
    try:
        items = service.assign_many(db, user, students, body.model_dump(exclude={"student_ids"}))
    except service.HomeworkRuleError as problem:
        db.rollback()
        raise _rule_error(problem, "No homework was assigned.") from None
    db.commit()
    subjects = _subjects(db, items)
    return HomeworkAssigned(
        items=[HomeworkMuallim.model_validate(view(item, subjects, user)) for item in items]
    )


@class_router.get("/due", response_model=list[HomeworkDue], responses=_ERRORS)
def homework_due(
    user: MuallimDep,
    db: DbSession,
    on: Annotated[date | None, Query(description="Defaults to today")] = None,
    overdue: Annotated[bool, Query(description="Only homework due before `on`")] = False,
) -> list[HomeworkDue]:
    """Unreviewed homework due by a day across students, oldest due date first."""
    rows = service.due(db, on or service.today(), overdue_only=overdue)
    subjects = _subjects(db, [item for item, _ in rows])
    return [
        HomeworkDue(**view(item, subjects, user).model_dump(), student_name=student.full_name)
        for item, student in rows
    ]
