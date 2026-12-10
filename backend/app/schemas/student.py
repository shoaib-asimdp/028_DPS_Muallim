"""Student schemas. Parents and students get ``StudentPublic``; only the Muallim's
``StudentMuallim`` carries the private notes (ROLE-PERMISSIONS §3 rule 5)."""

import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BeforeValidator, Field, StringConstraints

from app.models import StudentStatus
from app.models.meeting import MeetingProvider
from app.schemas.base import APIModel
from app.schemas.user import FullName


def _blank_to_none(value: object) -> object:
    return None if isinstance(value, str) and not value.strip() else value


Notes = Annotated[
    Annotated[str, StringConstraints(max_length=2000)] | None,
    BeforeValidator(_blank_to_none),
]


class StudentCreate(APIModel):
    """BR8: only name, enrolment date and private notes; no birth date, phone, email or photo."""

    full_name: FullName
    enrolled_on: date
    muallim_notes: Notes = None


class StudentUpdate(APIModel):
    """Only the fields sent are changed. Archive with ``status=left`` and ``left_on``."""

    full_name: FullName | None = None
    enrolled_on: date | None = None
    status: StudentStatus | None = None
    left_on: date | None = None
    muallim_notes: Notes = None


class StudentPublic(APIModel):
    id: uuid.UUID
    full_name: str
    enrolled_on: date
    status: StudentStatus
    left_on: date | None


class LoginSummary(APIModel):
    """The student's own login, as the Muallim sees it (MU-015, MU-016)."""

    user_id: uuid.UUID
    login_id: str
    is_active: bool
    must_change_password: bool
    last_login_at: datetime | None


class StudentMuallim(StudentPublic):
    muallim_notes: str | None
    has_login: bool
    login: LoginSummary | None = Field(
        default=None, description="Only on single-student responses, not in lists"
    )
    meeting_provider: MeetingProvider | None = Field(
        default=None,
        description="The meeting app of the student's own link, if any (MU-076); never the link",
    )
    created_at: datetime
    updated_at: datetime


StatusFilter = Literal["active", "paused", "left", "current", "all"]


class StudentPage(APIModel):
    items: list[StudentMuallim] | list[StudentPublic]
    total: int
    limit: int
    offset: int


Limit = Annotated[int, Field(ge=1, le=100)]
Offset = Annotated[int, Field(ge=0)]
