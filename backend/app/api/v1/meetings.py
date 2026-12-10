"""Online classes (MU-069): ``/students/{student_id}/meeting-room``,
``/students/{student_id}/meeting-invitations`` and the signed-in user's
``GET /meeting-invitations/open``.

The room and invitations are written by the Muallim; *joined* is written by the student or a
linked parent. Reads are scoped through the student (404 outside scope).
"""

import uuid

from fastapi import APIRouter, status

from app.api.deps import ActiveUserDep, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import MeetingInvitation, Student, User, UserRole
from app.schemas.meeting import (
    InvitationCreate,
    InvitationMuallim,
    InvitationPublic,
    MeetingRoomSet,
    MeetingRoomView,
)
from app.services import meetings as service
from app.services import students as student_service

router = APIRouter(prefix="/students/{student_id}", tags=["online classes"])
own_router = APIRouter(prefix="/meeting-invitations", tags=["online classes"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}


def _student(db: DbSession, user: User, student_id: uuid.UUID) -> Student:
    try:
        return student_service.get_accessible_student(db, user, student_id)
    except student_service.StudentNotFoundError:
        raise AppError(404, "NOT_FOUND", "Student not found.") from None


def _invitation(db: DbSession, student: Student, invitation_id: uuid.UUID) -> MeetingInvitation:
    try:
        return service.get_invitation(db, student, invitation_id)
    except service.InvitationNotFoundError:
        raise AppError(404, "NOT_FOUND", "Invitation not found.") from None


def _rule_error(problem: service.MeetingRuleError, message: str) -> AppError:
    return AppError(
        422,
        "VALIDATION_ERROR",
        message,
        details=[{"field": field, "issue": issue} for field, issue in problem.problems],
    )


def _closed() -> AppError:
    return AppError(409, "CONFLICT", "This class invitation has ended.")


def _public(item: MeetingInvitation, student: Student) -> InvitationPublic:
    return InvitationPublic(
        id=item.id,
        student_id=student.id,
        student_name=student.full_name,
        provider=item.provider,
        join_url=item.join_url,
        sent_at=item.sent_at,
        expires_at=item.expires_at,
        joined_at=item.joined_at,
    )


def _muallim(db: DbSession, item: MeetingInvitation, student: Student) -> InvitationMuallim:
    return InvitationMuallim(
        **_public(item, student).model_dump(),
        ended_at=item.ended_at,
        joined_by_name=service.joined_by_name(db, item),
    )


def _room(room: object) -> MeetingRoomView:
    return MeetingRoomView.model_validate(room, from_attributes=True)


@router.get("/meeting-room", response_model=MeetingRoomView | None, responses=_ERRORS)
def get_meeting_room(
    student_id: uuid.UUID, user: MuallimDep, db: DbSession
) -> MeetingRoomView | None:
    """The student's meeting link, or null."""
    room = service.get_room(db, _student(db, user, student_id))
    return _room(room) if room else None


@router.put("/meeting-room", response_model=MeetingRoomView, responses=_ERRORS)
def set_meeting_room(
    student_id: uuid.UUID, body: MeetingRoomSet, user: MuallimDep, db: DbSession
) -> MeetingRoomView:
    """Save or change the student's Zoom or Google Meet link (one student per meeting)."""
    student = _student(db, user, student_id)
    try:
        room = service.set_room(db, user, student, body.provider, body.join_url)
    except service.MeetingRuleError as problem:
        raise _rule_error(problem, "The meeting link was not saved.") from None
    db.commit()
    return _room(room)


@router.delete("/meeting-room", status_code=status.HTTP_204_NO_CONTENT, responses=_ERRORS)
def remove_meeting_room(student_id: uuid.UUID, user: MuallimDep, db: DbSession) -> None:
    """Remove the link; an open invitation ends with it."""
    student = _student(db, user, student_id)
    try:
        service.remove_room(db, user, student)
    except service.RoomNotFoundError:
        raise AppError(404, "NOT_FOUND", "This student has no meeting link.") from None
    db.commit()


@router.post(
    "/meeting-invitations",
    response_model=InvitationMuallim,
    status_code=status.HTTP_201_CREATED,
    responses=_ERRORS,
)
def send_invitation(
    student_id: uuid.UUID, body: InvitationCreate, user: MuallimDep, db: DbSession
) -> InvitationMuallim:
    """Invite the student to their class now; notifies the student and linked parents."""
    student = _student(db, user, student_id)
    try:
        item = service.invite(db, user, student, body.minutes)
    except service.MeetingRuleError as problem:
        raise _rule_error(problem, "The invitation was not sent.") from None
    db.commit()
    return _muallim(db, item, student)


@router.get(
    "/meeting-invitations/open",
    response_model=InvitationMuallim | InvitationPublic | None,
    responses=_ERRORS,
)
def get_open_invitation(
    student_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> InvitationMuallim | InvitationPublic | None:
    """The student's open invitation, with the link, or null."""
    student = _student(db, user, student_id)
    item = service.open_invitation(db, student)
    if item is None:
        return None
    return _muallim(db, item, student) if user.role is UserRole.MUALLIM else _public(item, student)


@router.post(
    "/meeting-invitations/{invitation_id}/end",
    response_model=InvitationMuallim,
    responses=_ERRORS,
)
def end_invitation(
    student_id: uuid.UUID, invitation_id: uuid.UUID, user: MuallimDep, db: DbSession
) -> InvitationMuallim:
    student = _student(db, user, student_id)
    item = _invitation(db, student, invitation_id)
    try:
        item = service.end(db, user, item)
    except service.InvitationClosedError:
        raise _closed() from None
    db.commit()
    return _muallim(db, item, student)


@router.post(
    "/meeting-invitations/{invitation_id}/joined",
    response_model=InvitationPublic,
    responses=_ERRORS,
)
def mark_joined(
    student_id: uuid.UUID, invitation_id: uuid.UUID, user: ActiveUserDep, db: DbSession
) -> InvitationPublic:
    """The student or a linked parent is joining; the Muallim sees it. Only while open."""
    if not service.may_join(user):
        raise AppError(403, "FORBIDDEN", "Only the student or a parent can join a class.")
    student = _student(db, user, student_id)
    item = _invitation(db, student, invitation_id)
    try:
        item = service.mark_joined(db, user, item)
    except service.InvitationClosedError:
        raise _closed() from None
    db.commit()
    return _public(item, student)


@own_router.get("/open", response_model=list[InvitationPublic], responses=_ERRORS)
def my_open_invitations(user: ActiveUserDep, db: DbSession) -> list[InvitationPublic]:
    """Open invitations for the students you can see: your children, or yourself."""
    return [_public(item, student) for item, student in service.open_for(db, user)]
