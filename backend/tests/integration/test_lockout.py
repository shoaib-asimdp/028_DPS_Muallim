"""MU-008 (in MU-051): account lockout after repeated wrong passwords (A3)."""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog, User
from app.services.auth import LOCKOUT, MAX_FAILED_LOGINS
from tests.factories import TEST_PASSWORD, make_user

LOGIN = "/api/v1/auth/login"
CHANGE = "/api/v1/auth/change-password"
WRONG = "definitely the wrong password"


@pytest.fixture
def create_user(session_factory: sessionmaker[Session]) -> Callable[..., User]:
    def _create(**fields: Any) -> User:
        with session_factory() as db:
            user = make_user(db, must_change_password=False, **fields)
            db.commit()
            return user

    return _create


def login(client: TestClient, password: str, login_id: str = "parent.one") -> Any:
    return client.post(LOGIN, json={"login_id": login_id, "password": password})


def fail(client: TestClient, times: int, login_id: str = "parent.one") -> None:
    for _ in range(times):
        assert login(client, WRONG, login_id).status_code == 401


def reload(session_factory: sessionmaker[Session], user: User) -> User:
    with session_factory() as db:
        fresh = db.get(User, user.id)
        assert fresh is not None
        return fresh


def test_a3_five_failures_lock_even_the_correct_password(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    fail(client, MAX_FAILED_LOGINS)

    response = login(client, TEST_PASSWORD)

    assert response.status_code == 423
    body = response.json()["error"]
    assert body["code"] == "ACCOUNT_LOCKED"
    assert "15 minutes" in body["message"]
    assert 14 * 60 < int(response.headers["retry-after"]) <= 15 * 60
    stored = reload(session_factory, user)
    assert stored.locked_until is not None
    assert stored.last_login_at is None
    with session_factory() as db:
        [entry] = db.scalars(select(AuditLog).where(AuditLog.action == "account_locked"))
        assert entry.entity_id == user.id


def test_four_failures_do_not_lock(client: TestClient, create_user: Callable[..., User]) -> None:
    create_user()
    fail(client, MAX_FAILED_LOGINS - 1)
    assert login(client, TEST_PASSWORD).status_code == 200


def test_success_resets_the_counter(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    fail(client, MAX_FAILED_LOGINS - 1)
    assert login(client, TEST_PASSWORD).status_code == 200
    assert reload(session_factory, user).failed_login_count == 0

    fail(client, MAX_FAILED_LOGINS - 1)  # four more: still not locked
    assert login(client, TEST_PASSWORD).status_code == 200


def test_lock_expires_by_itself(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    fail(client, MAX_FAILED_LOGINS)
    assert login(client, TEST_PASSWORD).status_code == 423

    # Move the lock into the past instead of waiting 15 minutes.
    with session_factory() as db:
        db.execute(
            update(User)
            .where(User.id == user.id)
            .values(locked_until=datetime.now(UTC) - timedelta(seconds=1))
        )
        db.commit()

    assert login(client, TEST_PASSWORD).status_code == 200
    stored = reload(session_factory, user)
    assert (stored.locked_until, stored.failed_login_count) == (None, 0)


def test_attempts_during_a_lock_do_not_extend_it(
    client: TestClient, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user()
    fail(client, MAX_FAILED_LOGINS)
    first_lock = reload(session_factory, user).locked_until

    for _ in range(3):
        assert login(client, WRONG).status_code == 423

    stored = reload(session_factory, user)
    assert stored.locked_until == first_lock
    assert stored.failed_login_count == 0


def test_lock_applies_to_one_account_only(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    create_user()
    create_user(login_id="parent.two")
    fail(client, MAX_FAILED_LOGINS)
    assert login(client, TEST_PASSWORD, "parent.two").status_code == 200


def test_unknown_login_ids_never_lock(client: TestClient) -> None:
    for _ in range(MAX_FAILED_LOGINS + 2):
        assert login(client, WRONG, "nobody.here").status_code == 401


def test_wrong_current_password_in_change_password_counts(
    client: TestClient, create_user: Callable[..., User]
) -> None:
    create_user()
    token = login(client, TEST_PASSWORD).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    body = {"current_password": WRONG, "new_password": "a brand new passphrase"}

    for _ in range(MAX_FAILED_LOGINS):
        assert client.post(CHANGE, json=body, headers=headers).status_code == 422

    locked = client.post(
        CHANGE,
        json={"current_password": TEST_PASSWORD, "new_password": "a brand new passphrase"},
        headers=headers,
    )
    assert locked.status_code == 423
    assert login(client, TEST_PASSWORD).status_code == 423


def test_lockout_window_is_fifteen_minutes() -> None:
    assert timedelta(minutes=15) == LOCKOUT
    assert MAX_FAILED_LOGINS == 5
