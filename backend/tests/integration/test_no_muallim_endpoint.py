"""MU-004 / BR1: the Muallim account can only be created with the server command."""

import pytest
from fastapi import FastAPI
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

WRITE_METHODS = {"POST", "PUT", "PATCH"}
ACCOUNT_CREATION_WORDS = ("muallim", "register", "signup", "sign-up", "bootstrap", "admin")


def test_no_write_route_can_create_a_muallim_account(app: FastAPI) -> None:
    write_routes = [
        route.path
        for route in app.routes
        if isinstance(route, APIRoute) and (route.methods or set()) & WRITE_METHODS
    ]
    offending = [
        path
        for path in write_routes
        if any(word in path.lower() for word in ACCOUNT_CREATION_WORDS)
    ]
    assert offending == []
    # Only these write routes may ever create users, and only parent/student roles
    # (added by MU-010/MU-013 with their own role checks).
    assert not any(path.rstrip("/").endswith("/users") for path in write_routes)


@pytest.mark.parametrize(
    "path",
    ["/api/v1/users", "/api/v1/muallim", "/api/v1/auth/register", "/api/v1/signup"],
)
def test_account_creation_paths_do_not_exist(client: TestClient, path: str) -> None:
    response = client.post(
        path, json={"role": "muallim", "login_id": "intruder", "password": "x" * 12}
    )
    assert response.status_code in (404, 405)
