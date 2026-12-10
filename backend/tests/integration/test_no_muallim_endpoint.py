"""MU-004 / BR1: the Muallim account can only be created with the server command."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from tests.routes import api_routes

WRITE_METHODS = {"POST", "PUT", "PATCH"}
ACCOUNT_CREATION_WORDS = ("muallim", "register", "signup", "sign-up", "bootstrap", "admin")


def test_route_listing_sees_the_real_routes(app: FastAPI) -> None:
    # Guards the test below against passing on an empty list.
    routes = dict(api_routes(app))
    assert {"GET"} <= routes["/health"]
    assert {"POST"} <= routes["/auth/login"]
    assert {"GET"} <= routes["/auth/me"]


def test_no_write_route_can_create_a_muallim_account(app: FastAPI) -> None:
    write_paths = [path for path, methods in api_routes(app) if methods & WRITE_METHODS]
    offending = [
        path for path in write_paths if any(word in path.lower() for word in ACCOUNT_CREATION_WORDS)
    ]
    assert offending == []
    # Generic user creation is not exposed; parent/student accounts get their own routes
    # (MU-010/MU-013) with role checks.
    assert not any(path.rstrip("/").endswith("/users") for path in write_paths)


@pytest.mark.parametrize(
    "path",
    ["/api/v1/users", "/api/v1/muallim", "/api/v1/auth/register", "/api/v1/signup"],
)
def test_account_creation_paths_do_not_exist(client: TestClient, path: str) -> None:
    response = client.post(
        path, json={"role": "muallim", "login_id": "intruder", "password": "x" * 12}
    )
    assert response.status_code in (404, 405)
