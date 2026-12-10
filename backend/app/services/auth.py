"""Sign-in, token refresh and sign-out. Works inside the caller's transaction; never commits."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import lru_cache

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.passwords import (
    PasswordPolicyError,
    hash_password,
    validate_password,
    verify_password,
)
from app.core.tokens import create_access_token, hash_refresh_token, new_refresh_token
from app.models import PushDevice, RefreshToken, User
from app.services.audit import record_audit

# Lockout (MU-008): this many consecutive wrong passwords lock the account for LOCKOUT.
MAX_FAILED_LOGINS = 5
LOCKOUT = timedelta(minutes=15)


class InvalidCredentialsError(Exception):
    """Unknown login ID, wrong password or deactivated account (deliberately not told apart)."""


class AccountLockedError(Exception):
    """Too many wrong passwords; ``locked_until`` says when the account opens again."""

    def __init__(self, locked_until: datetime) -> None:
        super().__init__("account locked")
        self.locked_until = locked_until


class PasswordChangeError(Exception):
    """A change-password request was refused; ``field`` names the input at fault."""

    def __init__(self, field: str, issue: str) -> None:
        super().__init__(issue)
        self.field = field
        self.issue = issue


class InvalidRefreshTokenError(Exception):
    """Unknown, expired, revoked or reused refresh token, or a deactivated user."""

    def __init__(self, *, reuse_detected: bool = False) -> None:
        super().__init__()
        # True when an already-rotated token came back: every session of the user was
        # revoked, and the caller must commit that before answering.
        self.reuse_detected = reuse_detected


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


def find_user_by_login_id(db: Session, login_id: str, *, lock: bool = False) -> User | None:
    query = select(User).where(func.lower(User.login_id) == login_id.strip().lower())
    if lock:
        query = query.with_for_update()  # failed-attempt counting must not race
    return db.scalar(query)


def locked_until(user: User, now: datetime) -> datetime | None:
    """When the account opens again, or None if it is not locked at ``now``."""
    if user.locked_until is not None and user.locked_until > now:
        return user.locked_until
    return None


def record_failed_attempt(db: Session, user: User, *, now: datetime) -> None:
    """Count a wrong password; the MAX_FAILED_LOGINS-th in a row locks the account.

    The counter restarts at 0 when the lock is set, so after the lock expires the user
    again has MAX_FAILED_LOGINS tries. The caller must commit even though the request fails.
    """
    user.failed_login_count += 1
    if user.failed_login_count >= MAX_FAILED_LOGINS:
        user.failed_login_count = 0
        user.locked_until = now + LOCKOUT
        record_audit(
            db,
            actor_user_id=None,
            action="account_locked",
            entity_type="user",
            entity_id=user.id,
            changes={"locked_until": user.locked_until.isoformat()},
        )
    db.flush()


def _clear_failed_attempts(user: User) -> None:
    user.failed_login_count = 0
    user.locked_until = None


def authenticate(
    db: Session, login_id: str, password: str, *, settings: Settings, now: datetime
) -> User:
    """Return the user for a correct login ID and password.

    Raises AccountLockedError while the account is locked (even for the right password)
    and InvalidCredentialsError otherwise. Every path checks one bcrypt hash, so timing
    does not reveal whether the login ID exists. A lock does reveal that an account
    exists; MU-008 accepts that so a locked user is told why sign-in fails.
    """
    user = find_user_by_login_id(db, login_id, lock=True)
    if user is None:
        verify_password(password, _dummy_hash(settings.bcrypt_rounds))
        raise InvalidCredentialsError
    password_ok = verify_password(password, user.password_hash)
    until = locked_until(user, now)
    if until is not None:
        raise AccountLockedError(until)  # attempts during a lock are not counted
    if not password_ok:
        record_failed_attempt(db, user, now=now)
        raise InvalidCredentialsError
    if not user.is_active:
        raise InvalidCredentialsError
    _clear_failed_attempts(user)
    return user


def _issue_tokens(
    db: Session, user: User, *, settings: Settings, now: datetime
) -> tuple[IssuedTokens, RefreshToken]:
    access_lifetime = timedelta(minutes=settings.access_token_minutes)
    access_token = create_access_token(
        user, signing_key=settings.signing_key, lifetime=access_lifetime, now=now
    )
    raw_refresh, refresh_hash = new_refresh_token()
    stored = RefreshToken(
        user_id=user.id,
        token_hash=refresh_hash,
        expires_at=now + timedelta(days=settings.refresh_token_days),
    )
    db.add(stored)
    issued = IssuedTokens(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=int(access_lifetime.total_seconds()),
        user=user,
    )
    return issued, stored


def login(
    db: Session, login_id: str, password: str, *, settings: Settings, now: datetime | None = None
) -> IssuedTokens:
    """Check credentials, then issue an access token and a stored refresh token."""
    issued_at = now or datetime.now(UTC)
    user = authenticate(db, login_id, password, settings=settings, now=issued_at)
    issued, _ = _issue_tokens(db, user, settings=settings, now=issued_at)
    user.last_login_at = issued_at
    record_audit(db, actor_user_id=user.id, action="login", entity_type="user", entity_id=user.id)
    db.flush()
    return issued


def revoke_all_sessions(db: Session, user: User, *, now: datetime) -> None:
    """Revoke every refresh token of the user and invalidate their access tokens. Their
    phones stop getting push notifications too (MU-065) until signed in again."""
    db.execute(delete(PushDevice).where(PushDevice.user_id == user.id))
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    user.token_version += 1


def refresh(
    db: Session, raw_token: str, *, settings: Settings, now: datetime | None = None
) -> IssuedTokens:
    """Rotate a refresh token: revoke it and issue a new pair.

    A token that was already rotated (``replaced_by_id`` set) coming back means it was
    copied, so every session of that user is revoked (reuse detection). The row is locked,
    so two concurrent refreshes with the same token cannot both succeed.
    """
    current = now or datetime.now(UTC)
    stored = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(raw_token))
        .with_for_update()
    )
    if stored is None:
        raise InvalidRefreshTokenError
    user = db.get(User, stored.user_id, with_for_update=True)
    if user is None:
        raise InvalidRefreshTokenError

    if stored.revoked_at is not None:
        if stored.replaced_by_id is not None:
            revoke_all_sessions(db, user, now=current)
            record_audit(
                db,
                actor_user_id=user.id,
                action="refresh_token_reuse",
                entity_type="user",
                entity_id=user.id,
            )
            db.flush()
            raise InvalidRefreshTokenError(reuse_detected=True)
        raise InvalidRefreshTokenError  # signed out with this token
    if stored.expires_at <= current or not user.is_active:
        raise InvalidRefreshTokenError

    issued, replacement = _issue_tokens(db, user, settings=settings, now=current)
    db.flush()  # assigns replacement.id
    stored.revoked_at = current
    stored.replaced_by_id = replacement.id
    db.flush()
    return issued


def logout(
    db: Session,
    user: User,
    raw_token: str,
    *,
    everywhere: bool = False,
    now: datetime | None = None,
) -> None:
    """Revoke the presented refresh token (if it is the user's and still active).

    ``everywhere`` revokes all of the user's refresh tokens and bumps ``token_version``,
    so every access token stops working too. Unknown tokens are ignored: the result is
    the same, and the answer does not reveal which tokens exist.
    """
    current = now or datetime.now(UTC)
    if everywhere:
        revoke_all_sessions(db, user, now=current)
    else:
        db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.token_hash == hash_refresh_token(raw_token),
                RefreshToken.user_id == user.id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=current)
        )
    record_audit(
        db,
        actor_user_id=user.id,
        action="logout_all" if everywhere else "logout",
        entity_type="user",
        entity_id=user.id,
    )
    db.flush()


def change_password(
    db: Session,
    user: User,
    current_password: str,
    new_password: str,
    *,
    settings: Settings,
    now: datetime | None = None,
) -> IssuedTokens:
    """Replace the user's password and end every other session.

    Checks the current password, the policy, and that the new one differs. Then clears
    ``must_change_password``, revokes all refresh tokens, bumps ``token_version`` and
    returns a fresh token pair for the device that made the change.
    """
    current = now or datetime.now(UTC)
    until = locked_until(user, current)
    if until is not None:
        raise AccountLockedError(until)
    if not verify_password(current_password, user.password_hash):
        # Counts toward the lockout, so a stolen session cannot guess the password.
        record_failed_attempt(db, user, now=current)
        raise PasswordChangeError("current_password", "The current password is incorrect.")
    try:
        validate_password(new_password)
    except PasswordPolicyError as problem:
        raise PasswordChangeError("new_password", str(problem)) from None
    if verify_password(new_password, user.password_hash):
        raise PasswordChangeError(
            "new_password", "Choose a password different from your current one."
        )

    _clear_failed_attempts(user)
    user.password_hash = hash_password(new_password, settings.bcrypt_rounds)
    user.must_change_password = False
    revoke_all_sessions(db, user, now=current)
    issued, _ = _issue_tokens(db, user, settings=settings, now=current)
    record_audit(
        db, actor_user_id=user.id, action="password_change", entity_type="user", entity_id=user.id
    )
    db.flush()
    return issued
