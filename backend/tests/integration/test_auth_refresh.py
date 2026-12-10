"""MU-006: POST /auth/refresh and POST /auth/logout (TESTING-STRATEGY A7, A9)."""

from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session, sessionmaker

from app.core.tokens import hash_refresh_token
from app.models import AuditLog, RefreshToken, User
from tests.factories import TEST_PASSWORD, make_user

LOGIN = "/api/v1/auth/login"
REFRESH = "/api/v1/auth/refresh"
LOGOUT = "/api/v1/auth/logout"
ME = "/api/v1/auth/me"


@pytest.fixture
def user(session_factory: sessionmaker[Session]) -> User:
    with session_factory() as db:
        created = make_user(db, login_id="parent.one")
        db.commit()
        return created


def sign_in(client: TestClient, login_id: str = "parent.one") -> dict[str, Any]:
    response = client.post(LOGIN, json={"login_id": login_id, "password": TEST_PASSWORD})
    assert response.status_code == 200
    body: dict[str, Any] = response.json()
    return body


def refresh(client: TestClient, token: str) -> Any:
    return client.post(REFRESH, json={"refresh_token": token})


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def assert_session_ended(response: Any) -> None:
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHENTICATED"
    assert response.headers["www-authenticate"] == "Bearer"


def stored(db: Session, raw: str) -> RefreshToken:
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw)))
    assert row is not None
    return row


# --- refresh -----------------------------------------------------------------------


def test_refresh_returns_a_new_pair_and_rotates(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    first = sign_in(client)

    response = refresh(client, first["refresh_token"])

    assert response.status_code == 200
    second = response.json()
    assert second["refresh_token"] != first["refresh_token"]
    assert second["user"]["id"] == str(user.id)
    assert second["expires_in"] == 15 * 60
    assert client.get(ME, headers=bearer(second["access_token"])).status_code == 200
    with session_factory() as db:
        old, new = stored(db, first["refresh_token"]), stored(db, second["refresh_token"])
        assert old.revoked_at is not None
        assert old.replaced_by_id == new.id
        assert new.revoked_at is None


def test_rotated_token_reuse_revokes_every_session(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    """A7: the old token stops working, and reusing it signs the user out everywhere."""
    phone = sign_in(client)
    tablet = sign_in(client)
    rotated = refresh(client, phone["refresh_token"]).json()

    assert_session_ended(refresh(client, phone["refresh_token"]))  # reuse

    # Every session is gone: the legitimate new pair and the other device.
    assert_session_ended(refresh(client, rotated["refresh_token"]))
    assert_session_ended(refresh(client, tablet["refresh_token"]))
    assert_session_ended(client.get(ME, headers=bearer(rotated["access_token"])))
    assert_session_ended(client.get(ME, headers=bearer(tablet["access_token"])))
    with session_factory() as db:
        refreshed = db.get(User, user.id)
        assert refreshed is not None
        assert refreshed.token_version == 1
        actions = db.scalars(select(AuditLog.action).where(AuditLog.entity_id == user.id)).all()
        assert "refresh_token_reuse" in actions
    # Signing in again still works.
    assert client.get(ME, headers=bearer(sign_in(client)["access_token"])).status_code == 200


@pytest.mark.parametrize("token", ["", "x" * 257])
def test_refresh_token_length_is_bounded(client: TestClient, token: str) -> None:
    assert refresh(client, token).status_code == 422


def test_unknown_refresh_token(client: TestClient) -> None:
    assert_session_ended(refresh(client, "not-a-real-token"))


def test_access_token_cannot_be_used_to_refresh(client: TestClient, user: User) -> None:
    assert_session_ended(refresh(client, sign_in(client)["access_token"][:256]))


def test_expired_refresh_token(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    raw = sign_in(client)["refresh_token"]
    with session_factory() as db:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.token_hash == hash_refresh_token(raw))
            .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
        db.commit()

    assert_session_ended(refresh(client, raw))


def test_deactivated_user_cannot_refresh(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    raw = sign_in(client)["refresh_token"]
    with session_factory() as db:
        db.execute(update(User).where(User.id == user.id).values(is_active=False))
        db.commit()

    assert_session_ended(refresh(client, raw))


def test_refresh_after_token_version_bump_gets_a_working_access_token(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    """A9 (mechanism): access tokens from before a token_version bump are rejected.

    The refresh token itself is revoked by whoever bumps the version (logout-all here;
    password reset later), so only a fresh sign-in gives a working session.
    """
    tokens = sign_in(client)
    with session_factory() as db:
        db.execute(update(User).where(User.id == user.id).values(token_version=5))
        db.commit()

    assert_session_ended(client.get(ME, headers=bearer(tokens["access_token"])))


# --- logout ------------------------------------------------------------------------


def test_logout_revokes_only_the_presented_token(client: TestClient, user: User) -> None:
    phone = sign_in(client)
    tablet = sign_in(client)

    response = client.post(
        LOGOUT,
        json={"refresh_token": phone["refresh_token"]},
        headers=bearer(phone["access_token"]),
    )

    assert response.status_code == 204
    assert response.content == b""
    assert_session_ended(refresh(client, phone["refresh_token"]))
    assert refresh(client, tablet["refresh_token"]).status_code == 200


def test_refresh_after_logout_does_not_trigger_reuse_detection(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    tokens = sign_in(client)
    client.post(
        LOGOUT,
        json={"refresh_token": tokens["refresh_token"]},
        headers=bearer(tokens["access_token"]),
    )

    assert_session_ended(refresh(client, tokens["refresh_token"]))
    with session_factory() as db:
        refreshed = db.get(User, user.id)
        assert refreshed is not None
        assert refreshed.token_version == 0


def test_logout_everywhere(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    phone = sign_in(client)
    tablet = sign_in(client)

    response = client.post(
        f"{LOGOUT}?all=true",
        json={"refresh_token": phone["refresh_token"]},
        headers=bearer(phone["access_token"]),
    )

    assert response.status_code == 204
    for session in (phone, tablet):
        assert_session_ended(refresh(client, session["refresh_token"]))
        assert_session_ended(client.get(ME, headers=bearer(session["access_token"])))
    with session_factory() as db:
        actions = db.scalars(select(AuditLog.action).where(AuditLog.entity_id == user.id)).all()
        assert "logout_all" in actions


def test_logout_requires_an_access_token(client: TestClient, user: User) -> None:
    tokens = sign_in(client)
    response = client.post(LOGOUT, json={"refresh_token": tokens["refresh_token"]})
    assert_session_ended(response)
    assert refresh(client, tokens["refresh_token"]).status_code == 200


def test_logout_cannot_revoke_another_users_token(
    client: TestClient, user: User, session_factory: sessionmaker[Session]
) -> None:
    with session_factory() as db:
        make_user(db, login_id="other.parent")
        db.commit()
    victim = sign_in(client)
    attacker = sign_in(client, "other.parent")

    response = client.post(
        LOGOUT,
        json={"refresh_token": victim["refresh_token"]},
        headers=bearer(attacker["access_token"]),
    )

    assert response.status_code == 204  # same answer, nothing revoked
    assert refresh(client, victim["refresh_token"]).status_code == 200


def test_refresh_responses_never_contain_the_password_hash(client: TestClient, user: User) -> None:
    response = refresh(client, sign_in(client)["refresh_token"])
    assert user.password_hash not in response.text
    assert "$2b$" not in response.text
