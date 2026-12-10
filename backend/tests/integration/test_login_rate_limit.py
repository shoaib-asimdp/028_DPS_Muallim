"""MU-062: too many sign-in attempts from one address → 429 with Retry-After."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

API = "/api/v1"
ATTEMPT = {"password": "not-the-password"}


@pytest.fixture
def app(test_settings: Settings, migrated_database: str) -> FastAPI:
    return create_app(test_settings.model_copy(update={"login_attempts_per_address": 3}))


def test_one_address_is_limited_across_accounts(client: TestClient, app: FastAPI) -> None:
    attempts = [
        client.post(f"{API}/auth/login", json={**ATTEMPT, "login_id": f"user{n}"}) for n in range(3)
    ]
    assert [r.status_code for r in attempts] == [401, 401, 401]

    blocked = client.post(f"{API}/auth/login", json={**ATTEMPT, "login_id": "someone.else"})
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "RATE_LIMITED"
    assert 1 <= int(blocked.headers["retry-after"]) <= 15 * 60

    # Another address is not affected.
    with TestClient(app, client=("203.0.113.9", 50000)) as other:
        response = other.post(f"{API}/auth/login", json={**ATTEMPT, "login_id": "user0"})
    assert response.status_code == 401
