"""Online classes (MU-069): each student's meeting link and invitations. Never commits.

A link belongs to one student (its meeting, not its exact text, is unique). An invitation
opens the class for one student for a limited time; while it is open, that student and
their linked parents can read the link. The link never goes into notifications, pushes,
audit entries or logs: audit entries name the provider and the meeting key only.
"""

import re
import uuid
from datetime import UTC, datetime, timedelta
from urllib.parse import urlsplit, urlunsplit

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    MeetingInvitation,
    MeetingProvider,
    MeetingRoom,
    Student,
    StudentStatus,
    User,
    UserRole,
)
from app.models.meeting import JOIN_URL_MAX
from app.services import notifications
from app.services.audit import record_audit
from app.services.students import scope_query

DEFAULT_MINUTES = 60
MIN_MINUTES = 15
MAX_MINUTES = 180
PROVIDER_NAMES = {MeetingProvider.ZOOM: "Zoom", MeetingProvider.GOOGLE_MEET: "Google Meet"}

_ZOOM_HOST = re.compile(r"(?:[a-z0-9-]+\.)*zoom\.us")
_ZOOM_MEETING = re.compile(r"/j/(\d{9,11})/?")
_ZOOM_PERSONAL = re.compile(r"/my/([A-Za-z0-9._-]{1,40})/?")
_MEET_CODE = re.compile(r"/([a-z]{3}-[a-z]{4}-[a-z]{3})/?")


class MeetingRuleError(Exception):
    """``problems`` lists (field, issue) pairs."""

    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(issue for _, issue in problems))
        self.problems = problems


class RoomNotFoundError(Exception):
    pass


class InvitationNotFoundError(Exception):
    pass


class InvitationClosedError(Exception):
    """Ended or expired: it can no longer be ended or joined."""


def now() -> datetime:
    return datetime.now(UTC)


# --- links ---------------------------------------------------------------------------------


def parse_link(provider: MeetingProvider, raw: str) -> tuple[str, str]:
    """(the link to store, the meeting's key), or MeetingRuleError on ``join_url``.

    Zoom: ``https://<…>zoom.us/j/<9 to 11 digits>`` or ``/my/<personal link>``, passcode kept.
    Google Meet: ``https://meet.google.com/abc-defg-hij``, stored without extras.
    """
    name = PROVIDER_NAMES[provider]
    wrong = MeetingRuleError([("join_url", f"Paste a {name} meeting link.")])
    text = raw.strip()
    if len(text) > JOIN_URL_MAX:
        raise MeetingRuleError([("join_url", "The link is too long.")])
    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError:
        raise wrong from None
    host = parts.hostname or ""
    if parts.scheme.lower() != "https" or parts.username or parts.password or port:
        raise wrong
    if provider is MeetingProvider.ZOOM:
        if not _ZOOM_HOST.fullmatch(host):
            raise wrong
        if meeting := _ZOOM_MEETING.fullmatch(parts.path):
            key = f"zoom:j:{meeting.group(1)}"
        elif personal := _ZOOM_PERSONAL.fullmatch(parts.path):
            key = f"zoom:my:{personal.group(1).lower()}"
        else:
            raise wrong
        return urlunsplit(("https", host, parts.path, parts.query, "")), key
    code = _MEET_CODE.fullmatch(parts.path.lower())
    if host != "meet.google.com" or code is None:
        raise wrong
    return f"https://meet.google.com/{code.group(1)}", f"meet:{code.group(1)}"


# --- the student's room ----------------------------------------------------------------------


def _room_audit(room: MeetingRoom | None) -> dict[str, str] | None:
    return {"provider": room.provider.value, "meeting": room.meeting_key} if room else None


def get_room(db: Session, student: Student) -> MeetingRoom | None:
    return db.get(MeetingRoom, student.id)


def providers_of(db: Session, student_ids: list[uuid.UUID]) -> dict[uuid.UUID, MeetingProvider]:
    """Which meeting app each of these students has a link for (MU-076): one query."""
    if not student_ids:
        return {}
    rows = db.execute(
        select(MeetingRoom.student_id, MeetingRoom.provider).where(
            MeetingRoom.student_id.in_(student_ids)
        )
    ).all()
    return {row.student_id: row.provider for row in rows}


def set_room(
    db: Session, actor: User, student: Student, provider: MeetingProvider, join_url: str
) -> MeetingRoom:
    if student.status is StudentStatus.LEFT:
        raise MeetingRuleError([("student", f"{student.full_name} is archived.")])
    url, key = parse_link(provider, join_url)
    taken = db.scalar(
        select(MeetingRoom.student_id).where(
            MeetingRoom.meeting_key == key, MeetingRoom.student_id != student.id
        )
    )
    if taken is not None:
        # Never says whose: the Muallim can find out, but the message stays generic.
        raise MeetingRuleError(
            [("join_url", "This meeting is already another student's link. Use a different one.")]
        )
    room = get_room(db, student)
    before = _room_audit(room)
    if room is None:
        room = MeetingRoom(student_id=student.id)
        db.add(room)
    room.provider = provider
    room.join_url = url
    room.meeting_key = key
    room.set_by = actor.id
    db.flush()
    record_audit(
        db,
        actor_user_id=actor.id,
        action="update" if before else "create",
        entity_type="meeting_room",
        entity_id=student.id,
        changes={"before": before, "after": _room_audit(room)},
    )
    db.refresh(room)
    return room


def remove_room(db: Session, actor: User, student: Student) -> None:
    """Remove the link; an open invitation ends with it."""
    room = get_room(db, student)
    if room is None:
        raise RoomNotFoundError
    for item in _unended(db, student):
        _close(db, actor, item, "link_removed")
    record_audit(
        db,
        actor_user_id=actor.id,
        action="delete",
        entity_type="meeting_room",
        entity_id=student.id,
        changes={"before": _room_audit(room)},
    )
    db.delete(room)
    db.flush()


# --- invitations -----------------------------------------------------------------------------


def is_open(item: MeetingInvitation, at: datetime | None = None) -> bool:
    return item.ended_at is None and item.expires_at > (at or now())


def _unended(db: Session, student: Student) -> list[MeetingInvitation]:
    return list(
        db.scalars(
            select(MeetingInvitation).where(
                MeetingInvitation.student_id == student.id, MeetingInvitation.ended_at.is_(None)
            )
        )
    )


def _close(db: Session, actor: User, item: MeetingInvitation, why: str) -> None:
    item.ended_at = now()
    notifications.withdraw(db, "meeting_invitation", item.id)
    record_audit(
        db,
        actor_user_id=actor.id,
        action="end",
        entity_type="meeting_invitation",
        entity_id=item.id,
        changes={"reason": why},
    )
    db.flush()


def open_invitation(db: Session, student: Student) -> MeetingInvitation | None:
    """The student's open invitation (not ended, not expired), if any."""
    item = db.scalar(
        select(MeetingInvitation).where(
            MeetingInvitation.student_id == student.id,
            MeetingInvitation.ended_at.is_(None),
            MeetingInvitation.expires_at > now(),
        )
    )
    return item


def invite(db: Session, actor: User, student: Student, minutes: int) -> MeetingInvitation:
    """Open the class for ``student``; an earlier invitation is replaced."""
    if student.status is StudentStatus.LEFT:
        raise MeetingRuleError([("student", f"{student.full_name} is archived.")])
    room = get_room(db, student)
    if room is None:
        raise MeetingRuleError([("join_url", "Add a meeting link for this student first.")])
    for earlier in _unended(db, student):
        _close(db, actor, earlier, "replaced")
    sent_at = now()
    item = MeetingInvitation(
        student_id=student.id,
        provider=room.provider,
        join_url=room.join_url,
        sent_by=actor.id,
        sent_at=sent_at,
        expires_at=sent_at + timedelta(minutes=minutes),
    )
    db.add(item)
    db.flush()
    record_audit(
        db,
        actor_user_id=actor.id,
        action="create",
        entity_type="meeting_invitation",
        entity_id=item.id,
        changes={"after": {**(_room_audit(room) or {}), "minutes": minutes}},
    )
    notifications.meeting_invited(db, student, item, minutes)
    db.refresh(item)
    return item


def get_invitation(db: Session, student: Student, invitation_id: uuid.UUID) -> MeetingInvitation:
    """By invitation id AND student id (PC3)."""
    item = db.scalar(
        select(MeetingInvitation).where(
            MeetingInvitation.id == invitation_id, MeetingInvitation.student_id == student.id
        )
    )
    if item is None:
        raise InvitationNotFoundError
    return item


def end(db: Session, actor: User, item: MeetingInvitation) -> MeetingInvitation:
    if not is_open(item):
        raise InvitationClosedError
    _close(db, actor, item, "ended")
    db.refresh(item)
    return item


def mark_joined(db: Session, user: User, item: MeetingInvitation) -> MeetingInvitation:
    """The student or a linked parent tapped Join. The first time is kept."""
    if not is_open(item):
        raise InvitationClosedError
    if item.joined_at is None:
        item.joined_at = now()
        item.joined_by = user.id
        record_audit(
            db,
            actor_user_id=user.id,
            action="join",
            entity_type="meeting_invitation",
            entity_id=item.id,
        )
        db.flush()
        db.refresh(item)
    return item


def open_for(db: Session, user: User) -> list[tuple[MeetingInvitation, Student]]:
    """Open invitations for the students ``user`` may see (current students only)."""
    query = (
        select(MeetingInvitation, Student)
        .join(Student, Student.id == MeetingInvitation.student_id)
        .where(
            MeetingInvitation.ended_at.is_(None),
            MeetingInvitation.expires_at > now(),
            Student.status != StudentStatus.LEFT,
        )
        .order_by(MeetingInvitation.sent_at.desc())
    )
    return [(item, student) for item, student in db.execute(scope_query(query, user)).all()]


def joined_by_name(db: Session, item: MeetingInvitation) -> str | None:
    person = db.get(User, item.joined_by) if item.joined_by else None
    return person.full_name if person else None


def may_join(user: User) -> bool:
    return user.role in (UserRole.PARENT, UserRole.STUDENT)
