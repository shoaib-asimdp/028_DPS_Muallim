"""Sign-in. Works inside the caller's transaction and never commits."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import lru_cache

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.passwords import hash_password, verify_password
from app.core.tokens import create_access_token, new_refresh_token
from app.models import RefreshToken, User
from app.services.audit import record_audit


class InvalidCredentialsError(Exception):
    """Unknown login ID, wrong password or deactivated account (deliberately not told apart)."""


@dataclass(frozen=True)
class IssuedTokens:
    access_token: str
    refresh_token: str
    expires_in: int
    user: User


@lru_cache
def _dummy_hash(rounds: int) -> str:
    # Checked when the login ID is unknown, so the response takes as long as a real check
    # and timing does not reveal which login IDs exist.
    return hash_password("dummy-password-for-timing", rounds)


def find_user_by_login_id(db: Session, login_id: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.login_id) == login_id.strip().lower()))


def authenticate(db: Session, login_id: str, password: str, *, settings: Settings) -> User:
    user = find_user_by_login_id(db, login_id)
    if user is None:
        verify_password(password, _dummy_hash(settings.bcrypt_rounds))
        raise InvalidCredentialsError
    password_ok = verify_password(password, user.password_hash)
    if not password_ok or not user.is_active:
        raise InvalidCredentialsError
    return user


def login(
    db: Session, login_id: str, password: str, *, settings: Settings, now: datetime | None = None
) -> IssuedTokens:
    """Check credentials, then issue an access token and a stored refresh token."""
    user = authenticate(db, login_id, password, settings=settings)
    issued_at = now or datetime.now(UTC)

    access_lifetime = timedelta(minutes=settings.access_token_minutes)
    access_token = create_access_token(
        user, signing_key=settings.signing_key, lifetime=access_lifetime, now=issued_at
    )
    raw_refresh, refresh_hash = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=refresh_hash,
            expires_at=issued_at + timedelta(days=settings.refresh_token_days),
        )
    )
    user.last_login_at = issued_at
    record_audit(db, actor_user_id=user.id, action="login", entity_type="user", entity_id=user.id)
    db.flush()
    return IssuedTokens(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=int(access_lifetime.total_seconds()),
        user=user,
    )
