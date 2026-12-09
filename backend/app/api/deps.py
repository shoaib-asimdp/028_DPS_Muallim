"""Shared route dependencies: database session, settings, current user."""

from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.core.tokens import InvalidTokenError, TokenExpiredError, decode_access_token
from app.db.session import get_db
from app.models import User

DbSession = Annotated[Session, Depends(get_db)]

_bearer = HTTPBearer(auto_error=False, description="Access token from POST /auth/login")
_CHALLENGE = {"WWW-Authenticate": "Bearer"}


def get_settings_from_app(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


AppSettings = Annotated[Settings, Depends(get_settings_from_app)]


def unauthenticated(code: str = "UNAUTHENTICATED") -> AppError:
    message = (
        "Your session has expired. Please sign in again."
        if code == "TOKEN_EXPIRED"
        else "Authentication is required."
    )
    return AppError(401, code, message, headers=_CHALLENGE)


def get_current_user(
    db: DbSession,
    settings: AppSettings,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    """Verify the bearer access token and load the user from the database.

    Rejects missing, malformed, wrongly signed, expired and non-access tokens, unknown or
    deactivated users and tokens issued before the user's token_version was bumped. The
    role comes from the database row, never from the token.
    """
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthenticated()
    try:
        claims = decode_access_token(credentials.credentials, signing_key=settings.signing_key)
    except TokenExpiredError:
        raise unauthenticated("TOKEN_EXPIRED") from None
    except InvalidTokenError:
        raise unauthenticated() from None

    user = db.get(User, claims.user_id)
    if user is None or not user.is_active or user.token_version != claims.token_version:
        raise unauthenticated()
    return user


CurrentUserDep = Annotated[User, Depends(get_current_user)]
