"""Online class schemas (MU-069). The link is in these responses only for the Muallim and,
while an invitation is open, for that student and their linked parents."""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import Field, StringConstraints

from app.models import MeetingProvider
from app.models.meeting import JOIN_URL_MAX
from app.schemas.base import APIModel
from app.services.meetings import DEFAULT_MINUTES, MAX_MINUTES, MIN_MINUTES

JoinUrl = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=JOIN_URL_MAX)
]


class MeetingRoomSet(APIModel):
    provider: MeetingProvider
    join_url: JoinUrl


class MeetingRoomView(APIModel):
    student_id: uuid.UUID
    provider: MeetingProvider
    join_url: str
    updated_at: datetime


class InvitationCreate(APIModel):
    minutes: Annotated[int, Field(ge=MIN_MINUTES, le=MAX_MINUTES)] = DEFAULT_MINUTES


class InvitationPublic(APIModel):
    id: uuid.UUID
    student_id: uuid.UUID
    student_name: str
    provider: MeetingProvider
    join_url: str
    sent_at: datetime
    expires_at: datetime
    joined_at: datetime | None


class InvitationMuallim(InvitationPublic):
    ended_at: datetime | None
    # The student or parent who first tapped Join.
    joined_by_name: str | None
