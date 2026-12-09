"""Family account schemas (MU-052): parents, parent-child links, student logins, resets.

Temporary passwords appear only in the response that creates or resets them.
"""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BeforeValidator, Field, StringConstraints

from app.models import GuardianRelation, StudentStatus
from app.schemas.base import APIModel
from app.schemas.student import _blank_to_none
from app.schemas.user import FullName, LoginId

# Digits with optional leading +, spaces, brackets and dashes; at most 20 characters.
PHONE_PATTERN = r"^\+?[0-9][0-9 ()-]{5,19}$"
Phone = Annotated[
    Annotated[str, StringConstraints(pattern=PHONE_PATTERN, max_length=20)] | None,
    BeforeValidator(_blank_to_none),
]


class ParentCreate(APIModel):
    """BR8: name, login ID and an optional phone; no email or address."""

    full_name: FullName
    login_id: LoginId
    phone: Phone = None


class ParentUpdate(APIModel):
    """Only the fields sent change. Send ``phone: null`` to remove the number."""

    full_name: FullName | None = None
    phone: Phone = None


class LinkedChild(APIModel):
    id: uuid.UUID
    full_name: str
    status: StudentStatus
    relationship: GuardianRelation


class ParentOut(APIModel):
    id: uuid.UUID
    full_name: str
    login_id: str
    phone: str | None
    is_active: bool
    must_change_password: bool
    last_login_at: datetime | None
    children: list[LinkedChild]


class ParentPage(APIModel):
    items: list[ParentOut]
    total: int
    limit: int
    offset: int


class ParentCreated(APIModel):
    parent: ParentOut
    temporary_password: str = Field(description="Shown once; only its hash is stored")


class LinkCreate(APIModel):
    parent_id: uuid.UUID
    relationship: GuardianRelation


class LinkedParent(APIModel):
    id: uuid.UUID
    full_name: str
    login_id: str
    phone: str | None
    is_active: bool
    relationship: GuardianRelation


class StudentLoginCreate(APIModel):
    login_id: LoginId


class StudentLogin(APIModel):
    user_id: uuid.UUID
    login_id: str
    is_active: bool
    must_change_password: bool
    last_login_at: datetime | None


class StudentLoginCreated(APIModel):
    login: StudentLogin
    temporary_password: str = Field(description="Shown once; only its hash is stored")


class TemporaryPassword(APIModel):
    temporary_password: str = Field(description="Shown once; only its hash is stored")


class AccountUpdate(APIModel):
    is_active: bool


class AccountOut(APIModel):
    id: uuid.UUID
    is_active: bool
    must_change_password: bool
