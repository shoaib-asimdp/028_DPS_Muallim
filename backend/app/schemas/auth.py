"""Authentication request/response schemas. No schema ever includes password_hash."""

import uuid
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.models import StudentStatus, UserRole
from app.schemas.base import APIModel


class LoginRequest(APIModel):
    # Lengths are bounded but the format is not checked: a malformed login ID simply
    # fails like any other wrong credentials.
    login_id: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    # Not stripped (spaces are part of the password); 1024 caps the work per request.
    password: Annotated[
        str,
        StringConstraints(min_length=1, max_length=1024, strip_whitespace=False),
        Field(repr=False),
    ]


# 43 characters in practice (32 random bytes, URL-safe base64); the bound only limits work.
RefreshTokenValue = Annotated[
    str, StringConstraints(min_length=1, max_length=256, strip_whitespace=False), Field(repr=False)
]


class RefreshRequest(APIModel):
    refresh_token: RefreshTokenValue


class LogoutRequest(APIModel):
    refresh_token: RefreshTokenValue


class ChangePasswordRequest(APIModel):
    # Not stripped; the policy (10-72 bytes) is checked by the service so the error can
    # name the field without echoing the value.
    current_password: Annotated[
        str,
        StringConstraints(min_length=1, max_length=1024, strip_whitespace=False),
        Field(repr=False),
    ]
    new_password: Annotated[
        str,
        StringConstraints(min_length=1, max_length=1024, strip_whitespace=False),
        Field(repr=False),
    ]


class ChildSummary(APIModel):
    id: uuid.UUID
    full_name: str
    status: StudentStatus


class CurrentUser(APIModel):
    id: uuid.UUID
    role: UserRole
    login_id: str
    full_name: str
    must_change_password: bool
    children: list[ChildSummary] | None = Field(
        default=None, description="Parents only: linked children, sorted by name (MU-018)"
    )
    student_id: uuid.UUID | None = Field(
        default=None, description="Students only: their own student record (MU-019)"
    )


class TokenResponse(APIModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"  # noqa: S105 - OAuth token type name
    expires_in: int = Field(description="Access token lifetime in seconds")
    user: CurrentUser
