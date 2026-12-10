"""Lesson progress (MU-053): ``/students/{student_id}/progress``.

Writes are Muallim-only. Reads are scoped through the student (404 outside scope) and
entries are looked up by entry id AND student id (PC3).
"""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import object_session

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import Book, LessonType, ProgressEntry, Student, Subject, User, UserRole
from app.schemas.attendance import BulkProgress
from app.schemas.progress import (
    BookRef,
    ProgressCreate,
    ProgressMuallim,
    ProgressPage,
    ProgressPublic,
    ProgressUpdate,
    SubjectProgress,
    SubjectRef,
    VoidRequest,
)
from app.schemas.student import Limit, Offset
from app.services import progress as service
from app.services import students as student_service

router = APIRouter(prefix="/students/{student_id}/progress", tags=["progress"])
bulk_router = APIRouter(prefix="/progress", tags=["progress"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}
_PUBLIC_FIELDS = tuple(ProgressPublic.model_fields)


def _student(db: DbSession, user: User, student_id: uuid.UUID) -> Student:
    try:
        return student_service.get_accessible_student(db, user, student_id)
    except student_service.StudentNotFoundError:
        raise AppError(404, "NOT_FOUND", "Student not found.") from None


def _entry(db: DbSession, user: User, student: Student, entry_id: uuid.UUID) -> ProgressEntry:
    try:
        return service.get_entry(db, user, student, entry_id)
    except service.ProgressNotFoundError:
        raise AppError(404, "NOT_FOUND", "Lesson entry not found.") from None


def _rule_error(problem: service.ProgressRuleError, message: str) -> AppError:
    return AppError(
        422,
        "VALIDATION_ERROR",
        message,
        details=[{"field": field, "issue": issue} for field, issue in problem.problems],
    )


def _subjects(db: DbSession, entries: list[ProgressEntry]) -> dict[uuid.UUID, Subject]:
    ids = {entry.subject_id for entry in entries}
    return {subject.id: subject for subject in db.query(Subject).filter(Subject.id.in_(ids))}


def _book_ref(entry: ProgressEntry) -> BookRef | None:
    """The lesson's book (MU-070), from the session's identity map when already loaded."""
    session = object_session(entry)
    book = session.get(Book, entry.book_id) if session and entry.book_id else None
    return BookRef(id=book.id, title=book.title) if book else None


def view(entry: ProgressEntry, subject: Subject, viewer: User) -> ProgressMuallim | ProgressPublic:
    """The Muallim's view adds who recorded it and the void fields (PC7, S5)."""
    values = {
        field: getattr(entry, field) for field in _PUBLIC_FIELDS if field not in ("subject", "book")
    }
    values["subject"] = SubjectRef(id=subject.id, name=subject.name, kind=subject.kind)
    values["book"] = _book_ref(entry)
    if viewer.role is UserRole.MUALLIM:
        return ProgressMuallim(
            **values,
            recorded_by=entry.recorded_by,
            voided_at=entry.voided_at,
            void_reason=entry.void_reason,
            updated_at=entry.updated_at,
        )
    return ProgressPublic(**values)


def _muallim_view(db: DbSession, entry: ProgressEntry, user: User) -> ProgressMuallim:
    subject = db.get(Subject, entry.subject_id)
    assert subject is not None  # noqa: S101 - FK guarantees it
    result = view(entry, subject, user)
    assert isinstance(result, ProgressMuallim)  # noqa: S101 - Muallim-only routes
    return result


@router.get("", response_model=ProgressPage, responses=_ERRORS)
def list_progress(
    student_id: uuid.UUID,
    user: ActiveUserDep,
    db: DbSession,
    date_from: Annotated[date | None, Query(alias="from")] = None,
    date_to: Annotated[date | None, Query(alias="to")] = None,
    subject_id: uuid.UUID | None = None,
    lesson_type: LessonType | None = None,
    include_voided: Annotated[
        bool, Query(description="Muallim only; ignored for parents and students")
    ] = False,
    limit: Annotated[Limit, Query()] = 20,
    offset: Annotated[Offset, Query()] = 0,
) -> ProgressPage:
    """The student's lessons, newest first. Voided entries only for the Muallim on request."""
    student = _student(db, user, student_id)
    page = service.list_entries(
        db,
        user,
        student,
        date_from=date_from,
        date_to=date_to,
        subject_id=subject_id,
        lesson_type=lesson_type,
        include_voided=include_voided,
        limit=limit,
        offset=offset,
    )
    subjects = _subjects(db, page.items)
    items = [view(entry, subjects[entry.subject_id], user) for entry in page.items]
    return ProgressPage.model_construct(items=items, total=page.total, limit=limit, offset=offset)


@router.get("/summary", response_model=list[SubjectProgress], responses=_ERRORS)
def progress_summary(
    student_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> list[SubjectProgress]:
    """Per subject: the latest lesson, and lessons and average rating over the last 30 days."""
    student = _student(db, user, student_id)
    result = []
    for item in service.summary(db, student):
        latest = view(item.latest, item.subject, user)
        result.append(
            SubjectProgress(
                subject=latest.subject,
                latest=ProgressPublic.model_validate(
                    latest.model_dump(include=set(_PUBLIC_FIELDS))
                ),
                entries_last_30_days=item.entries_last_30_days,
                average_rating_last_30_days=item.average_rating_last_30_days,
            )
        )
    return result


@router.post(
    "", response_model=ProgressMuallim, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def create_progress(
    student_id: uuid.UUID, body: ProgressCreate, user: MuallimDep, db: DbSession
) -> ProgressMuallim:
    """Record a lesson: subject, date, type, portion, outcome, rating and remarks."""
    student = _student(db, user, student_id)
    try:
        entry = service.create_entry(db, user, student, body.model_dump())
    except service.ProgressRuleError as problem:
        raise _rule_error(problem, "The lesson could not be recorded.") from None
    db.commit()
    return _muallim_view(db, entry, user)


@router.get("/{entry_id}", response_model=ProgressMuallim | ProgressPublic, responses=_ERRORS)
def get_progress(
    student_id: uuid.UUID, entry_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> ProgressMuallim | ProgressPublic:
    student = _student(db, user, student_id)
    entry = _entry(db, user, student, entry_id)
    subject = db.get(Subject, entry.subject_id)
    assert subject is not None  # noqa: S101 - FK guarantees it
    return view(entry, subject, user)


@router.patch("/{entry_id}", response_model=ProgressMuallim, responses=_ERRORS)
def update_progress(
    student_id: uuid.UUID,
    entry_id: uuid.UUID,
    body: ProgressUpdate,
    user: MuallimDep,
    db: DbSession,
) -> ProgressMuallim:
    """Correct an entry (audited, before and after). Voided entries cannot be edited."""
    student = _student(db, user, student_id)
    entry = _entry(db, user, student, entry_id)
    try:
        entry = service.update_entry(
            db, user, entry, body.model_dump(include=body.model_fields_set)
        )
    except service.ProgressRuleError as problem:
        raise _rule_error(problem, "The lesson could not be updated.") from None
    db.commit()
    return _muallim_view(db, entry, user)


@router.post("/{entry_id}/void", response_model=ProgressMuallim, responses=_ERRORS)
def void_progress(
    student_id: uuid.UUID,
    entry_id: uuid.UUID,
    body: VoidRequest,
    user: MuallimDep,
    db: DbSession,
) -> ProgressMuallim:
    """Void a wrong entry with a reason. It is kept, but parents and students no longer see it."""
    student = _student(db, user, student_id)
    entry = _entry(db, user, student, entry_id)
    try:
        entry = service.void_entry(db, user, entry, reason=body.reason)
    except service.AlreadyVoidedError:
        raise AppError(409, "CONFLICT", "This entry is already voided.") from None
    db.commit()
    return _muallim_view(db, entry, user)


class BulkResult(BaseModel):
    items: list[ProgressMuallim]


@bulk_router.post(
    "/bulk", response_model=BulkResult, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def create_progress_bulk(body: BulkProgress, user: MuallimDep, db: DbSession) -> BulkResult:
    """Lessons for several students (Today screen). One invalid row saves nothing, and every
    problem names its row: ``entries.<n>.<field>``.

    A row may carry its own ``id`` (MU-064: saves kept on the phone while offline). A row whose
    id is already saved for the same student is not recorded again: the saved lesson is
    returned, so sending the same save twice is harmless."""
    problems: list[dict[str, str]] = []
    created: list[ProgressEntry] = []
    seen: set[uuid.UUID] = set()
    for index, row in enumerate(body.entries):
        data = row.model_dump(exclude={"student_id"})
        if row.id is not None:
            existing = db.get(ProgressEntry, row.id)
            if row.id in seen or (existing is not None and existing.student_id != row.student_id):
                problems.append(
                    {"field": f"entries.{index}.id", "issue": "This id is already used."}
                )
                continue
            seen.add(row.id)
            if existing is not None:
                created.append(existing)
                continue
        try:
            student = student_service.get_accessible_student(db, user, row.student_id)
            created.append(service.create_entry(db, user, student, data))
        except student_service.StudentNotFoundError:
            problems.append({"field": f"entries.{index}.student_id", "issue": "Student not found."})
        except service.ProgressRuleError as problem:
            problems.extend(
                {"field": f"entries.{index}.{field}", "issue": issue}
                for field, issue in problem.problems
            )
    if problems:
        db.rollback()
        raise AppError(422, "VALIDATION_ERROR", "No lessons were saved.", details=problems)
    db.commit()
    return BulkResult(items=[_muallim_view(db, entry, user) for entry in created])
