"""MU-005: POST /auth/login and GET /auth/me (TESTING-STRATEGY A1, A2, A4-A6, A8, A11)."""

import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session, sessionmaker

from app.core import passwords
from app.core.tokens import ALGORITHM, create_access_token, hash_refresh_token
from app.models import AuditLog, RefreshToken, User, UserRole
from tests.conftest import TEST_JWT_SECRET
from tests.factories import TEST_PASSWORD, make_user

LOGIN = "/api/v1/auth/login"
ME = "/api/v1/auth/me"


@pytest.fixture
def create_user(session_factory: sessionmaker[Session]) -> Callable[..., User]:
    def _create(**fields: Any) -> User:
        with session_factory() as db:
            user = make_user(db, **fields)
            db.commit()
            return user

    return _create


def login(client: TestClient, login_id: str, password: str = TEST_PASSWORD) -> Any:
    return client.post(LOGIN, json={"login_id": login_id, "password": password})


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def assert_unauthenticated(response: Any, code: str = "UNAUTHENTICATED") -> None:
    assert response.status_code == 401
    assert response.json()["error"]["code"] == code
    assert response.headers["www-authenticate"] == "Bearer"


# --- A1: login --------------------------------------------------------------------


@pytest.mark.parametrize("role", list(UserRole))
def test_a1_login_returns_tokens_and_the_user(
    client: TestClient, create_user: Callable[..., User], role: UserRole
) -> None:
    user = create_user(role=role, login_id=f"{role.value}.one")

    response = login(client, f"{role.value}.one")

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 15 * 60
    assert body["user"] == {
        "id": str(user.id),
        "role": role.value,
        "login_id": f"{role.value}.one",
        "full_name": "Test Person",
        "must_change_password": True,
        # A parent with no links has an empty list; a student without a record has none.
        "children": [] if role is UserRole.PARENT else None,
        "student_id": None,
    }
    claims = jwt.decode(body["access_token"], TEST_JWT_SECRET, algorithms=[ALGORITHM])
    assert claims["sub"] == str(user.id)
    assert claims["type"] == "access"


def test_login_ignores_login_id_case_and_surrounding_spaces(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    create_user(login_id="Aisha.K")
    assert login(client, "  aisha.k ").status_code == 200


def test_login_stores_only_the_refresh_token_hash(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    body = login(client, "parent.one").json()

    with session_factory() as db:
        [stored] = db.scalars(select(RefreshToken).where(RefreshToken.user_id == user.id))
        assert stored.token_hash == hash_refresh_token(body["refresh_token"])
        assert stored.token_hash != body["refresh_token"]
        assert stored.revoked_at is None
        lifetime = stored.expires_at - stored.created_at
        assert timedelta(days=29, hours=23) < lifetime <= timedelta(days=30, seconds=5)


def test_login_records_last_login_and_an_audit_row(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    login(client, "parent.one")

    with session_factory() as db:
        refreshed = db.get(User, user.id)
        assert refreshed is not None
        assert refreshed.last_login_at is not None
        [entry] = db.scalars(select(AuditLog).where(AuditLog.action == "login"))
        assert (entry.actor_user_id, entry.entity_id, entry.changes) == (user.id, user.id, None)


# --- A2: wrong credentials ---------------------------------------------------------


def test_a2_wrong_password_and_unknown_login_id_look_identical(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    create_user()

    wrong_password = login(client, "parent.one", "wrong password here")
    unknown_user = login(client, "nobody.here", "wrong password here")

    for response in (wrong_password, unknown_user):
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"
    first, second = wrong_password.json()["error"], unknown_user.json()["error"]
    assert first["message"] == second["message"]
    assert first["details"] == second["details"] == []


def test_unknown_login_id_still_checks_a_password_hash(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls: list[str] = []
    original = passwords.verify_password

    def spy(password: str, password_hash: str) -> bool:
        calls.append(password_hash)
        return original(password, password_hash)

    monkeypatch.setattr("app.services.auth.verify_password", spy)
    login(client, "nobody.here", "some password")

    assert len(calls) == 1  # same bcrypt work as a real account, so timing reveals nothing
    assert calls[0].startswith("$2b$04$")


def test_deactivated_user_cannot_log_in(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    with session_factory() as db:
        db.execute(update(User).where(User.id == user.id).values(is_active=False))
        db.commit()

    response = login(client, "parent.one")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_failed_login_issues_no_tokens(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    create_user()
    login(client, "parent.one", "wrong password here")
    with session_factory() as db:
        assert db.scalars(select(RefreshToken)).all() == []


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"login_id": "", "password": "x"},
        {"login_id": "parent.one", "password": ""},
        {"login_id": "parent.one", "password": "x" * 1025},
        {"login_id": "parent.one", "password": "secret-value-1", "role": "muallim"},
    ],
)
def test_malformed_login_requests_are_validation_errors(
    client: TestClient, body: dict[str, str]
) -> None:
    response = client.post(LOGIN, json=body)
    assert response.status_code == 422
    assert "secret-value-1" not in response.text


# --- /auth/me and token checks -----------------------------------------------------


def test_me_returns_the_signed_in_user(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    user = create_user(role=UserRole.STUDENT, login_id="student.one")
    token = login(client, "student.one").json()["access_token"]

    response = client.get(ME, headers=bearer(token))

    assert response.status_code == 200
    assert response.json()["id"] == str(user.id)
    assert response.json()["role"] == "student"


def token_for(user: User, *, lifetime: timedelta = timedelta(minutes=15), **kwargs: Any) -> str:
    return create_access_token(user, signing_key=TEST_JWT_SECRET, lifetime=lifetime, **kwargs)


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer"},
        {"Authorization": "Bearer not.a.jwt"},
        {"Authorization": "Basic dXNlcjpwYXNz"},
        {"Authorization": "Token abc"},
    ],
    ids=["missing", "empty-bearer", "malformed", "basic-auth", "other-scheme"],
)
def test_a4_missing_or_malformed_tokens(client: TestClient, headers: dict[str, str]) -> None:
    assert_unauthenticated(client.get(ME, headers=headers))


def test_a4_wrong_signature_and_alg_none(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    user = create_user()
    now = datetime.now(UTC)
    payload = {
        "sub": str(user.id),
        "role": "muallim",
        "tv": 0,
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=5),
        "jti": "x",
    }
    wrong_key = jwt.encode(payload, "attacker-key-that-is-long-enough-012345", algorithm="HS256")
    alg_none = jwt.encode(payload, None, algorithm="none")

    assert_unauthenticated(client.get(ME, headers=bearer(wrong_key)))
    assert_unauthenticated(client.get(ME, headers=bearer(alg_none)))


def test_a5_expired_access_token(client: TestClient, create_user: Callable[..., User]) -> None:
    user = create_user()
    expired = token_for(user, now=datetime.now(UTC) - timedelta(hours=1))

    assert_unauthenticated(client.get(ME, headers=bearer(expired)), "TOKEN_EXPIRED")


def test_a6_refresh_token_cannot_be_used_as_access_token(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    create_user()
    refresh_token = login(client, "parent.one").json()["refresh_token"]

    assert_unauthenticated(client.get(ME, headers=bearer(refresh_token)))


def test_a8_deactivated_user_with_a_still_valid_token(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    token = login(client, "parent.one").json()["access_token"]
    with session_factory() as db:
        db.execute(update(User).where(User.id == user.id).values(is_active=False))
        db.commit()

    assert_unauthenticated(client.get(ME, headers=bearer(token)))


def test_token_issued_before_a_token_version_bump_is_rejected(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    token = login(client, "parent.one").json()["access_token"]
    with session_factory() as db:
        db.execute(update(User).where(User.id == user.id).values(token_version=1))
        db.commit()

    assert_unauthenticated(client.get(ME, headers=bearer(token)))


def test_token_for_a_user_that_does_not_exist(client: TestClient) -> None:
    ghost = User(id=uuid.uuid4(), role=UserRole.MUALLIM, token_version=0)
    assert_unauthenticated(client.get(ME, headers=bearer(token_for(ghost))))


def test_role_comes_from_the_database_not_the_token(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    user = create_user(role=UserRole.PARENT)
    forged_role = User(id=user.id, role=UserRole.MUALLIM, token_version=0)  # claims "muallim"

    response = client.get(ME, headers=bearer(token_for(forged_role)))

    assert response.status_code == 200
    assert response.json()["role"] == "parent"


# --- A11: the password hash never leaves the server ---------------------------------


def test_a11_password_hash_is_never_returned(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    user = create_user()
    login_response = login(client, "parent.one")
    me_response = client.get(ME, headers=bearer(login_response.json()["access_token"]))

    for response in (login_response, me_response):
        assert "password" not in response.text.replace("must_change_password", "")
        assert user.password_hash not in response.text
        assert "$2b$" not in response.text
