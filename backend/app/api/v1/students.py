"""Student records (MU-010, MU-011, MU-012), their parents (MU-014) and login (MU-015).

Writes are Muallim-only; reads are scoped.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.api.deps import ActiveUserDep, AppSettings, DbSession, MuallimDep
from app.api.v1.parents import login_id_taken, no_store
from app.core.errors import AppError
from app.models import Student, User, UserRole
from app.models.meeting import MeetingProvider
from app.schemas.account import (
    LinkCreate,
    LinkedParent,
    StudentLogin,
    StudentLoginCreate,
    StudentLoginCreated,
)
from app.schemas.student import (
    Limit,
    LoginSummary,
    Offset,
    StatusFilter,
    StudentCreate,
    StudentMuallim,
    StudentPage,
    StudentPublic,
    StudentUpdate,
)
from app.services import accounts, links, meetings
from app.services import students as service
from app.services.users import LoginIdTakenError

router = APIRouter(prefix="/students", tags=["students"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}


def _not_found() -> AppError:
    return AppError(404, "NOT_FOUND", "Student not found.")


def _muallim_view(
    student: Student, login: User | None = None, meeting: MeetingProvider | None = None
) -> StudentMuallim:
    return StudentMuallim(
        id=student.id,
        full_name=student.full_name,
        enrolled_on=student.enrolled_on,
        status=student.status,
        left_on=student.left_on,
        muallim_notes=student.muallim_notes,
        has_login=service.has_login(student),
        login=LoginSummary.model_validate(
            {"user_id": login.id, **{f: getattr(login, f) for f in _LOGIN_FIELDS}}
        )
        if login
        else None,
        meeting_provider=meeting,
        created_at=student.created_at,
        updated_at=student.updated_at,
    )


_LOGIN_FIELDS = ("login_id", "is_active", "must_change_password", "last_login_at")


def _detail(db: DbSession, student: Student) -> StudentMuallim:
    """The Muallim's single-student view, with the student's login if there is one."""
    room = meetings.get_room(db, student)
    return _muallim_view(
        student, accounts.get_student_login(db, student), room.provider if room else None
    )


def _rule_error(message: str, field: str, issue: str) -> AppError:
    return AppError(422, "VALIDATION_ERROR", message, details=[{"field": field, "issue": issue}])


def _muallim_student(db: DbSession, user: User, student_id: uuid.UUID) -> Student:
    try:
        return service.get_accessible_student(db, user, student_id)
    except service.StudentNotFoundError:
        raise _not_found() from None


def _out(
    student: Student, viewer: User, meeting: MeetingProvider | None = None
) -> StudentMuallim | StudentPublic:
    """The Muallim's view includes private notes; everyone else gets the public view."""
    if viewer.role is UserRole.MUALLIM:
        return _muallim_view(student, meeting=meeting)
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
    rooms = (
        meetings.providers_of(db, [student.id for student in page.items])
        if user.role is UserRole.MUALLIM
        else {}
    )
    items = [_out(student, user, rooms.get(student.id)) for student in page.items]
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
    if user.role is UserRole.MUALLIM:
        return _detail(db, student)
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
    return _detail(db, student)


def _linked_parent(link: links.ParentLink) -> LinkedParent:
    parent = link.parent
    return LinkedParent(
        id=parent.id,
        full_name=parent.full_name,
        login_id=parent.login_id,
        phone=parent.phone,
        is_active=parent.is_active,
        relationship=link.relationship,
    )


@router.get("/{student_id}/parents", response_model=list[LinkedParent], responses=_ERRORS)
def list_student_parents(
    student_id: uuid.UUID, user: MuallimDep, db: DbSession
) -> list[LinkedParent]:
    """Parents linked to the student (Muallim only)."""
    student = _muallim_student(db, user, student_id)
    return [_linked_parent(link) for link in links.parents_of(db, student)]


@router.post(
    "/{student_id}/parents",
    response_model=LinkedParent,
    status_code=status.HTTP_201_CREATED,
    responses=_ERRORS,
)
def link_parent(
    student_id: uuid.UUID, body: LinkCreate, user: MuallimDep, db: DbSession
) -> LinkedParent:
    """Link a parent to the child; the parent can see the child from now on."""
    student = _muallim_student(db, user, student_id)
    try:
        link = links.link_parent(
            db, user, student, parent_id=body.parent_id, relationship=body.relationship
        )
    except accounts.AccountRuleError as problem:
        raise _rule_error("The parent could not be linked.", problem.field, problem.issue) from None
    except links.LinkExistsError:
        raise AppError(409, "CONFLICT", "This parent is already linked to the student.") from None
    db.commit()
    return _linked_parent(link)


@router.delete(
    "/{student_id}/parents/{parent_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=_ERRORS,
)
def unlink_parent(
    student_id: uuid.UUID, parent_id: uuid.UUID, user: MuallimDep, db: DbSession
) -> Response:
    """Remove the link; the parent loses access to the child immediately."""
    student = _muallim_student(db, user, student_id)
    try:
        links.unlink_parent(db, user, student, parent_id=parent_id)
    except links.LinkNotFoundError:
        raise AppError(404, "NOT_FOUND", "This parent is not linked to the student.") from None
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{student_id}/login",
    response_model=StudentLoginCreated,
    status_code=status.HTTP_201_CREATED,
    responses=_ERRORS,
)
def create_student_login(
    student_id: uuid.UUID,
    body: StudentLoginCreate,
    user: MuallimDep,
    db: DbSession,
    settings: AppSettings,
    response: Response,
) -> StudentLoginCreated:
    """Give the student their own login, with a temporary password returned only here."""
    student = _muallim_student(db, user, student_id)
    try:
        created = accounts.create_student_login(
            db, user, student, login_id=body.login_id, rounds=settings.bcrypt_rounds
        )
    except accounts.StudentHasLoginError:
        raise AppError(409, "CONFLICT", "This student already has a login.") from None
    except LoginIdTakenError:
        raise login_id_taken() from None
    except accounts.AccountRuleError as problem:
        raise _rule_error("The login could not be created.", problem.field, problem.issue) from None
    db.commit()
    no_store(response)
    login = created.user
    return StudentLoginCreated(
        login=StudentLogin(
            user_id=login.id,
            login_id=login.login_id,
            is_active=login.is_active,
            must_change_password=login.must_change_password,
            last_login_at=login.last_login_at,
        ),
        temporary_password=created.temporary_password,
    )
