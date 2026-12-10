"""Account input types shared by the CLI and (later) the API."""

from typing import Annotated

from pydantic import AfterValidator, Field, StringConstraints

from app.core.passwords import validate_password
from app.models.user import LOGIN_ID_PATTERN
from app.schemas.base import APIModel

# 3-64 characters: letters, digits, ".", "_", "+", "-" (ARCHITECTURE §7.1). Case is kept
# as entered; uniqueness and sign-in ignore case.
LoginId = Annotated[str, StringConstraints(pattern=LOGIN_ID_PATTERN)]

FullName = Annotated[str, StringConstraints(min_length=1, max_length=120)]


def _check_password(value: str) -> str:
    validate_password(value)
    return value


# Kept exactly as typed (no whitespace stripping) and hidden from repr/logs.
Password = Annotated[
    str,
    StringConstraints(strip_whitespace=False),
    AfterValidator(_check_password),
    Field(repr=False),
]


class MuallimCreate(APIModel):
    """Input for the create-muallim command."""

    full_name: FullName
    login_id: LoginId
    password: Password
