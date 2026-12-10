"""Revision (MU-057): ``/students/{student_id}/revisions`` plus ``GET /revisions/due``
(Muallim, across students).

Writes are Muallim-only. Reads are scoped through the student (404 outside scope) and items
are looked up by revision id AND student id (PC3).
"""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import RevisionItem, RevisionStatus, Student, Subject, User, UserRole
from app.schemas.progress import SubjectRef
from app.schemas.revision import (
    RevisionDue,
    RevisionLink,
    RevisionMuallim,
    RevisionPage,
    RevisionPublic,
    RevisionReschedule,
    RevisionSchedule,
    RevisionScheduled,
    RevisionUpdate,
)
from app.schemas.student import Limit, Offset
from app.services import revision as service
from app.services import students as student_service

router = APIRouter(prefix="/students/{student_id}/revisions", tags=["revision"])
due_router = APIRouter(prefix="/revisions", tags=["revision"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}
_PUBLIC_FIELDS = tuple(
    field
    for field in RevisionPublic.model_fields
    if field not in ("subject", "rescheduled_from", "rescheduled_to")
)


def _student(db: DbSession, user: User, student_id: uuid.UUID) -> Student:
    try:
        return student_service.get_accessible_student(db, user, student_id)
    except student_service.StudentNotFoundError:
        raise AppError(404, "NOT_FOUND", "Student not found.") from None


def _item(db: DbSession, student: Student, revision_id: uuid.UUID) -> RevisionItem:
    try:
        return service.get_item(db, student, revision_id)
    except service.RevisionNotFoundError:
        raise AppError(404, "NOT_FOUND", "Revision not found.") from None


def _rule_error(problem: service.RevisionRuleError, message: str) -> AppError:
    return AppError(
        422,
        "VALIDATION_ERROR",
        message,
        details=[{"field": field, "issue": issue} for field, issue in problem.problems],
    )


class _Views:
    """Subjects and reschedule links for a set of items, loaded once."""

    def __init__(self, db: DbSession, items: list[RevisionItem], viewer: User) -> None:
        ids = {item.subject_id for item in items if item.subject_id}
        self.subjects: dict[uuid.UUID, Subject] = (
            {s.id: s for s in db.query(Subject).filter(Subject.id.in_(ids))} if ids else {}
        )
        self.links = service.links(db, items)
        self.viewer = viewer

    def __call__(self, item: RevisionItem) -> RevisionMuallim | RevisionPublic:
        """The Muallim's view adds who scheduled it (PC7, S5)."""
        values = {field: getattr(item, field) for field in _PUBLIC_FIELDS}
        subject = self.subjects.get(item.subject_id) if item.subject_id else None
        values["subject"] = (
            SubjectRef(id=subject.id, name=subject.name, kind=subject.kind) if subject else None
        )
        for key, found in (
            ("rescheduled_from", self.links.moved_from.get(item.id)),
            ("rescheduled_to", self.links.moved_to.get(item.id)),
        ):
            values[key] = RevisionLink(id=found[0], scheduled_for=found[1]) if found else None
        if self.viewer.role is UserRole.MUALLIM:
            return RevisionMuallim(
                **values, recorded_by=item.recorded_by, updated_at=item.updated_at
            )
        return RevisionPublic(**values)

    def muallim(self, item: RevisionItem) -> RevisionMuallim:
        result = self(item)
        assert isinstance(result, RevisionMuallim)  # noqa: S101 - Muallim-only routes
        return result


@router.get("", response_model=RevisionPage, responses=_ERRORS)
def list_revision(
    student_id: uuid.UUID,
    user: ActiveUserDep,
    db: DbSession,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
    status_in: Annotated[
        list[RevisionStatus] | None, Query(alias="status", description="Repeatable")
    ] = None,
    newest_first: Annotated[bool, Query(description="Latest date first")] = False,
    limit: Annotated[Limit, Query()] = 20,
    offset: Annotated[Offset, Query()] = 0,
) -> RevisionPage:
    """The student's revision by date (earliest first unless ``newest_first``)."""
    student = _student(db, user, student_id)
    page = service.list_items(
        db,
        student,
        date_from=date_from,
        date_to=date_to,
        statuses=status_in,
        newest_first=newest_first,
        limit=limit,
        offset=offset,
    )
    views = _Views(db, page.items, user)
    return RevisionPage.model_construct(
        items=[views(item) for item in page.items], total=page.total, limit=limit, offset=offset
    )


@router.post(
    "", response_model=RevisionScheduled, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def schedule_revision(
    student_id: uuid.UUID, body: RevisionSchedule, user: MuallimDep, db: DbSession
) -> RevisionScheduled:
    """Schedule one or several revisions; one problem schedules nothing. Problems are named
    ``items.<n>.<field>``."""
    student = _student(db, user, student_id)
    try:
        items = service.schedule(db, user, student, [item.model_dump() for item in body.items])
    except service.RevisionRuleError as problem:
        db.rollback()
        raise _rule_error(problem, "No revision was scheduled.") from None
    db.commit()
    views = _Views(db, items, user)
    return RevisionScheduled(items=[views.muallim(item) for item in items])


@router.get("/{revision_id}", response_model=RevisionMuallim | RevisionPublic, responses=_ERRORS)
def get_revision(
    student_id: uuid.UUID, revision_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> RevisionMuallim | RevisionPublic:
    student = _student(db, user, student_id)
    item = _item(db, student, revision_id)
    return _Views(db, [item], user)(item)


@router.patch("/{revision_id}", response_model=RevisionMuallim, responses=_ERRORS)
def update_revision(
    student_id: uuid.UUID,
    revision_id: uuid.UUID,
    body: RevisionUpdate,
    user: MuallimDep,
    db: DbSession,
) -> RevisionMuallim:
    """Edit while pending, and/or record or correct the result (audited). A result never
    goes back to pending, and a rescheduled item keeps its result (409)."""
    student = _student(db, user, student_id)
    item = _item(db, student, revision_id)
    try:
        item = service.update(db, user, item, body.model_dump(include=body.model_fields_set))
    except service.RevisionRuleError as problem:
        raise _rule_error(problem, "The revision could not be updated.") from None
    except service.RevisionConflictError as conflict:
        raise AppError(409, "CONFLICT", str(conflict)) from None
    db.commit()
    return _Views(db, [item], user).muallim(item)


@router.post(
    "/{revision_id}/reschedule",
    response_model=RevisionMuallim,
    status_code=status.HTTP_201_CREATED,
    responses=_ERRORS,
)
def reschedule_revision(
    student_id: uuid.UUID,
    revision_id: uuid.UUID,
    body: RevisionReschedule,
    user: MuallimDep,
    db: DbSession,
) -> RevisionMuallim:
    """Move revision to a later day. The original stays (missed or cancelled) and the new,
    linked item is returned."""
    student = _student(db, user, student_id)
    item = _item(db, student, revision_id)
    try:
        later = service.reschedule(
            db,
            user,
            student,
            item,
            scheduled_for=body.scheduled_for,
            mark_as=RevisionStatus(body.mark_as) if body.mark_as else None,
            remarks=body.remarks,
        )
    except service.RevisionRuleError as problem:
        db.rollback()
        raise _rule_error(problem, "The revision could not be rescheduled.") from None
    except service.RevisionConflictError as conflict:
        raise AppError(409, "CONFLICT", str(conflict)) from None
    db.commit()
    return _Views(db, [later], user).muallim(later)


@due_router.get("/due", response_model=list[RevisionDue], responses=_ERRORS)
def revision_due(
    user: MuallimDep,
    db: DbSession,
    on: Annotated[date | None, Query(description="Defaults to today")] = None,
    overdue: Annotated[bool, Query(description="Only revision scheduled before `on`")] = False,
) -> list[RevisionDue]:
    """Pending revision scheduled up to a day across students, oldest first."""
    rows = service.due(db, on or service.today(), overdue_only=overdue)
    views = _Views(db, [item for item, _ in rows], user)
    return [
        RevisionDue(**views.muallim(item).model_dump(), student_name=student.full_name)
        for item, student in rows
    ]
