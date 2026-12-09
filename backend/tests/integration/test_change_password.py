"""MU-007: POST /auth/change-password and the forced first-login change (A10)."""

from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.dependencies.models import Dependant
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.api.deps import ActiveUserDep, get_current_user, require_password_changed
from app.core.config import Settings
from app.core.passwords import verify_password
from app.main import create_app
from app.models import AuditLog, User, UserRole
from tests.factories import TEST_PASSWORD, make_user
from tests.routes import all_api_routes

LOGIN = "/api/v1/auth/login"
CHANGE = "/api/v1/auth/change-password"
REFRESH = "/api/v1/auth/refresh"
LOGOUT = "/api/v1/auth/logout"
ME = "/api/v1/auth/me"
PROBE = "/api/v1/probe"  # stands in for /students etc. until those routes exist
NEW_PASSWORD = "a brand new passphrase"

probe = APIRouter()


@probe.get("/probe")
def probe_route(user: ActiveUserDep) -> dict[str, str]:
    return {"role": user.role.value}


@pytest.fixture
def app(test_settings: Settings, migrated_database: str) -> FastAPI:
    application = create_app(test_settings)
    application.include_router(probe, prefix="/api/v1")
    return application


@pytest.fixture
def create_user(session_factory: sessionmaker[Session]) -> Callable[..., User]:
    def _create(**fields: Any) -> User:
        with session_factory() as db:
            user = make_user(db, **fields)
            db.commit()
            return user

    return _create


def sign_in(client: Any, login_id: str, password: str = TEST_PASSWORD) -> dict[str, Any]:
    response = client.post(LOGIN, json={"login_id": login_id, "password": password})
    assert response.status_code == 200
    body: dict[str, Any] = response.json()
    return body


def bearer(tokens: dict[str, Any]) -> dict[str, str]:
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def change(client: Any, tokens: dict[str, Any], current: str, new: str) -> Any:
    return client.post(
        CHANGE, json={"current_password": current, "new_password": new}, headers=bearer(tokens)
    )


# --- A10: the flag blocks everything except the three auth endpoints ------------------


def test_a10_user_with_temporary_password_is_blocked(
    client: Any, create_user: Callable[..., User]
) -> None:
    create_user(role=UserRole.PARENT, login_id="parent.one", must_change_password=True)
    tokens = sign_in(client, "parent.one")
    assert tokens["user"]["must_change_password"] is True

    blocked = client.get(PROBE, headers=bearer(tokens))
    assert blocked.status_code == 403
    assert blocked.json()["error"]["code"] == "PASSWORD_CHANGE_REQUIRED"

    assert client.get(ME, headers=bearer(tokens)).status_code == 200
    assert change(client, tokens, TEST_PASSWORD, NEW_PASSWORD).status_code == 200


def test_a10_logout_is_allowed_with_a_temporary_password(
    client: Any, create_user: Callable[..., User]
) -> None:
    create_user(login_id="parent.one", must_change_password=True)
    tokens = sign_in(client, "parent.one")
    response = client.post(
        LOGOUT, json={"refresh_token": tokens["refresh_token"]}, headers=bearer(tokens)
    )
    assert response.status_code == 204


def test_after_the_change_everything_is_open(client: Any, create_user: Callable[..., User]) -> None:
    create_user(login_id="parent.one", must_change_password=True)
    tokens = sign_in(client, "parent.one")

    changed = change(client, tokens, TEST_PASSWORD, NEW_PASSWORD).json()

    assert changed["user"]["must_change_password"] is False
    assert client.get(PROBE, headers=bearer(changed)).json() == {"role": "parent"}


def test_user_without_the_flag_is_not_blocked(
    client: Any, create_user: Callable[..., User]
) -> None:
    create_user(role=UserRole.MUALLIM, login_id="teacher", must_change_password=False)
    assert client.get(PROBE, headers=bearer(sign_in(client, "teacher"))).status_code == 200


def _depends_on(dependant: Dependant, target: Callable[..., Any]) -> bool:
    return any(dep.call is target or _depends_on(dep, target) for dep in dependant.dependencies)


def test_every_authenticated_route_enforces_the_flag(app: FastAPI) -> None:
    """New routes must use ActiveUserDep; only these three may skip the check."""
    # Paths are relative to the /api/v1 include prefix.
    allowed = {"/auth/me", "/auth/change-password", "/auth/logout"}
    routes = all_api_routes(app)
    authenticated = [r for r in routes if _depends_on(r.dependant, get_current_user)]
    assert {r.path for r in authenticated} >= allowed | {"/probe"}  # guards a vacuous pass

    missing = [
        r.path
        for r in authenticated
        if r.path not in allowed and not _depends_on(r.dependant, require_password_changed)
    ]
    assert missing == []


# --- change-password -------------------------------------------------------------------


def test_change_updates_hash_clears_flag_and_audits(
    client: Any, create_user: Callable[..., User], session_factory: sessionmaker[Session]
) -> None:
    user = create_user(login_id="parent.one", must_change_password=True)
    tokens = sign_in(client, "parent.one")

    response = change(client, tokens, TEST_PASSWORD, NEW_PASSWORD)

    assert response.status_code == 200
    assert NEW_PASSWORD not in response.text
    with session_factory() as db:
        stored = db.get(User, user.id)
        assert stored is not None
        assert stored.must_change_password is False
        assert verify_password(NEW_PASSWORD, stored.password_hash)
        assert not verify_password(TEST_PASSWORD, stored.password_hash)
        [entry] = db.scalars(select(AuditLog).where(AuditLog.action == "password_change"))
        assert entry.actor_user_id == user.id
        assert entry.changes is None  # never the password or its hash
    # New password signs in; the old one does not.
    assert sign_in(client, "parent.one", NEW_PASSWORD)["user"]["must_change_password"] is False
    old = client.post(LOGIN, json={"login_id": "parent.one", "password": TEST_PASSWORD})
    assert old.status_code == 401


def test_change_ends_every_other_session(client: Any, create_user: Callable[..., User]) -> None:
    create_user(login_id="parent.one")
    this_phone = sign_in(client, "parent.one")
    other_phone = sign_in(client, "parent.one")

    changed = change(client, this_phone, TEST_PASSWORD, NEW_PASSWORD).json()

    # The other device's access and refresh tokens no longer work...
    assert client.get(ME, headers=bearer(other_phone)).status_code == 401
    other_refresh = client.post(REFRESH, json={"refresh_token": other_phone["refresh_token"]})
    assert other_refresh.status_code == 401
    # ...nor do the ones this device used for the change; the returned pair does.
    assert client.get(ME, headers=bearer(this_phone)).status_code == 401
    assert client.get(ME, headers=bearer(changed)).status_code == 200
    assert client.post(REFRESH, json={"refresh_token": changed["refresh_token"]}).status_code == 200


@pytest.mark.parametrize(
    ("current", "new", "field", "issue"),
    [
        ("wrong current pass", NEW_PASSWORD, "current_password", "incorrect"),
        (TEST_PASSWORD, TEST_PASSWORD, "new_password", "different"),
        (TEST_PASSWORD, "short", "new_password", "at least 10"),
        (TEST_PASSWORD, "          ", "new_password", "blank"),
        (TEST_PASSWORD, "x" * 73, "new_password", "72"),
    ],
    ids=["wrong-current", "same-as-current", "too-short", "blank", "too-long"],
)
def test_refused_changes(
    client: Any,
    create_user: Callable[..., User],
    session_factory: sessionmaker[Session],
    current: str,
    new: str,
    field: str,
    issue: str,
) -> None:
    user = create_user(login_id="parent.one", must_change_password=True)
    tokens = sign_in(client, "parent.one")

    response = change(client, tokens, current, new)

    # 422, not 401: the app must not treat a typo as an ended session.
    assert response.status_code == 422
    [detail] = response.json()["error"]["details"]
    assert detail["field"] == field
    assert issue in detail["issue"]
    assert current not in response.text
    assert new.strip() == "" or new not in response.text
    # Nothing changed and the session still works.
    assert client.get(ME, headers=bearer(tokens)).status_code == 200
    with session_factory() as db:
        stored = db.get(User, user.id)
        assert stored is not None
        assert stored.must_change_password is True
        assert stored.token_version == 0


def test_change_requires_an_access_token(client: Any) -> None:
    response = client.post(
        CHANGE, json={"current_password": TEST_PASSWORD, "new_password": NEW_PASSWORD}
    )
    assert response.status_code == 401


@pytest.fixture(autouse=True)
def _no_leftover_overrides(app: FastAPI) -> Iterator[None]:
    yield
    app.dependency_overrides.clear()
