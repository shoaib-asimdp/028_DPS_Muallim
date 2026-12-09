import uuid
import warnings
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.tokens import (
    ALGORITHM,
    InvalidTokenError,
    TokenExpiredError,
    create_access_token,
    decode_access_token,
    hash_refresh_token,
    new_refresh_token,
)
from app.models import User, UserRole

KEY = "unit-test-signing-key-0123456789abcdef"


def make_user(token_version: int = 0) -> User:
    return User(id=uuid.uuid4(), role=UserRole.PARENT, login_id="p1", token_version=token_version)


def claims_for(token: str) -> dict[str, object]:
    return jwt.decode(token, KEY, algorithms=[ALGORITHM])


def test_access_token_round_trip_and_claims() -> None:
    user = make_user(token_version=3)
    now = datetime.now(UTC)
    token = create_access_token(user, signing_key=KEY, lifetime=timedelta(minutes=15), now=now)

    decoded = decode_access_token(token, signing_key=KEY)
    assert decoded.user_id == user.id
    assert decoded.token_version == 3

    claims = claims_for(token)
    assert set(claims) == {"sub", "role", "tv", "type", "iat", "exp", "jti"}
    assert claims["type"] == "access"
    assert claims["role"] == "parent"
    assert claims["exp"] == int((now + timedelta(minutes=15)).timestamp())
    assert jwt.get_unverified_header(token)["alg"] == "HS256"


def test_every_token_has_a_unique_id() -> None:
    user = make_user()
    first = create_access_token(user, signing_key=KEY, lifetime=timedelta(minutes=1))
    second = create_access_token(user, signing_key=KEY, lifetime=timedelta(minutes=1))
    assert claims_for(first)["jti"] != claims_for(second)["jti"]


def test_expired_token() -> None:
    past = datetime.now(UTC) - timedelta(hours=1)
    token = create_access_token(
        make_user(), signing_key=KEY, lifetime=timedelta(minutes=15), now=past
    )
    with pytest.raises(TokenExpiredError):
        decode_access_token(token, signing_key=KEY)


def forge(payload: dict[str, object], key: str = KEY, algorithm: str = ALGORITHM) -> str:
    return jwt.encode(payload, key, algorithm=algorithm)


def valid_payload(**overrides: object) -> dict[str, object]:
    now = datetime.now(UTC)
    payload: dict[str, object] = {
        "sub": str(uuid.uuid4()),
        "role": "muallim",
        "tv": 0,
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=5),
        "jti": "x",
    }
    payload.update(overrides)
    return payload


def other_algorithm_token(payload: dict[str, object]) -> str:
    # Signed with HS512 and our key, to prove only HS256 is accepted. PyJWT warns that the
    # key is short for HS512; that is irrelevant here because the token must be rejected.
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", jwt.warnings.InsecureKeyLengthWarning)
        return forge(payload, algorithm="HS512")


def unsigned_token(payload: dict[str, object]) -> str:
    return jwt.encode(payload, None, algorithm="none")


@pytest.mark.parametrize(
    "token",
    [
        "not-a-jwt",
        "",
        forge(valid_payload(), key="another-key-of-sufficient-length-0123"),
        forge(valid_payload(type="refresh")),
        forge(valid_payload(tv="0")),
        forge(valid_payload(tv=True)),
        forge(valid_payload(sub="not-a-uuid")),
        forge({k: v for k, v in valid_payload().items() if k != "tv"}),
        forge({k: v for k, v in valid_payload().items() if k != "exp"}),
        other_algorithm_token(valid_payload()),
        unsigned_token(valid_payload()),
    ],
    ids=[
        "garbage",
        "empty",
        "wrong-key",
        "wrong-type",
        "tv-string",
        "tv-bool",
        "sub-not-uuid",
        "missing-tv",
        "missing-exp",
        "other-algorithm",
        "alg-none",
    ],
)
def test_invalid_tokens_are_rejected(token: str) -> None:
    with pytest.raises(InvalidTokenError):
        decode_access_token(token, signing_key=KEY)


def test_refresh_tokens_are_random_and_only_the_hash_is_kept() -> None:
    raw, digest = new_refresh_token()
    other_raw, _ = new_refresh_token()

    assert raw != other_raw
    assert len(raw) >= 43  # 32 random bytes, URL-safe base64
    assert digest == hash_refresh_token(raw)
    assert len(digest) == 64
    assert raw not in digest
