"""Access tokens (JWT, HS256) and opaque refresh tokens (docs/ROLE-PERMISSIONS.md §2).

Access token claims: sub (user id), role, tv (token_version), type="access", iat, exp, jti.
The role claim is informational only: every request re-reads the user, role included,
from the database. Refresh tokens are random 256-bit strings; only their SHA-256 hash is
stored.
"""

import hashlib
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import jwt

from app.models import User

ALGORITHM = "HS256"
ACCESS_TOKEN_TYPE = "access"  # noqa: S105 - a claim value, not a secret
REQUIRED_CLAIMS = ["sub", "role", "tv", "type", "iat", "exp", "jti"]


class TokenExpiredError(Exception):
    """The access token was valid but has expired."""


class InvalidTokenError(Exception):
    """The token is malformed, wrongly signed, of the wrong type or missing claims."""


@dataclass(frozen=True)
class AccessTokenClaims:
    user_id: uuid.UUID
    token_version: int


def create_access_token(
    user: User, *, signing_key: str, lifetime: timedelta, now: datetime | None = None
) -> str:
    issued = now or datetime.now(UTC)
    payload = {
        "sub": str(user.id),
        "role": user.role.value,
        "tv": user.token_version,
        "type": ACCESS_TOKEN_TYPE,
        "iat": issued,
        "exp": issued + lifetime,
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, signing_key, algorithm=ALGORITHM)


def decode_access_token(token: str, *, signing_key: str) -> AccessTokenClaims:
    """Verify signature, algorithm, expiry, type and required claims."""
    try:
        payload = jwt.decode(
            token,
            signing_key,
            algorithms=[ALGORITHM],  # never "none", never asymmetric algorithms
            options={"require": REQUIRED_CLAIMS},
        )
    except jwt.ExpiredSignatureError:
        raise TokenExpiredError from None
    except jwt.InvalidTokenError:
        raise InvalidTokenError from None

    if payload.get("type") != ACCESS_TOKEN_TYPE:
        raise InvalidTokenError
    version = payload.get("tv")
    if not isinstance(version, int) or isinstance(version, bool):
        raise InvalidTokenError
    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except ValueError:
        raise InvalidTokenError from None
    return AccessTokenClaims(user_id=user_id, token_version=version)


def new_refresh_token() -> tuple[str, str]:
    """Return (raw token for the client, SHA-256 hex digest for the database)."""
    raw = secrets.token_urlsafe(32)  # 256 bits
    return raw, hash_refresh_token(raw)


def hash_refresh_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
