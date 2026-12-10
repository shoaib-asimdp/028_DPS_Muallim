"""TESTING-STRATEGY §5: every write route refuses parents and students with 403.

The exceptions: a linked parent marking homework as seen (MU-065; students are still refused,
see test_homework_seen.py), and the student or a linked parent joining their online class
(MU-069; see test_meetings.py).

Routes are discovered from the app, so a new write route is checked automatically.
"""

import re
import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.integration.conftest import People
from tests.routes import api_routes

WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
# Self-service account routes every signed-in (or signing-in) user may call.
SELF_SERVICE = {
    "/auth/login",
    "/auth/refresh",
    "/auth/logout",
    "/auth/change-password",
    # Your own notifications (MU-058; S4 is tested in test_notifications.py).
    "/notifications/read-all",
    "/notifications/{notification_id}/read",
    # Your own phones for push notifications (MU-065; tested in test_push.py).
    "/devices",
    "/devices/remove",
}


# Writes a parent may make (students may not); see test_homework_seen.py.
PARENT_WRITES = {("POST", "/students/{student_id}/homework/{homework_id}/seen")}
# Writes a student and a linked parent may make; see test_meetings.py.
FAMILY_WRITES = {("POST", "/students/{student_id}/meeting-invitations/{invitation_id}/joined")}


def write_routes(app: FastAPI) -> list[tuple[str, str]]:
    found = []
    for path, methods in api_routes(app):
        for method in sorted(methods & WRITE_METHODS):
            if path not in SELF_SERVICE:
                found.append((method, path))
    return found


def test_the_matrix_is_not_empty(app: FastAPI) -> None:
    routes = write_routes(app)
    assert ("POST", "/students") in routes
    assert ("PATCH", "/subjects/{subject_id}") in routes


def _discovered() -> list[tuple[str, str]]:
    """Write routes of a fresh app, listed at collection time (creating it opens no connection)."""
    settings = Settings(env="test", database_url="postgresql+psycopg://x@localhost/x_test")
    return write_routes(create_app(settings))


@pytest.mark.parametrize("role", ["parent", "student"])
@pytest.mark.parametrize(("method", "path"), _discovered())
def test_parents_and_students_cannot_write(
    client: TestClient, people: People, role: str, method: str, path: str
) -> None:
    if role == "parent" and (method, path) in PARENT_WRITES:
        pytest.skip("a parent may make this write (MU-065)")
    if (method, path) in FAMILY_WRITES:
        pytest.skip("the student and a linked parent may make this write (MU-069)")
    url = "/api/v1" + re.sub(r"\{[^}]+\}", str(uuid.uuid4()), path)
    response = client.request(method, url, json={}, headers=people.as_role(role))
    assert response.status_code == 403, (method, path, response.text)
    assert response.json()["error"]["code"] == "FORBIDDEN"


def test_p1_muallim_is_not_forbidden_on_any_write(client: TestClient, people: People) -> None:
    for method, path in _discovered():
        if (method, path) in PARENT_WRITES | FAMILY_WRITES:
            continue  # the parent's own confirmation; the Muallim is refused on purpose
        url = "/api/v1" + re.sub(r"\{[^}]+\}", str(uuid.uuid4()), path)
        response = client.request(method, url, json={}, headers=people.muallim)
        assert response.status_code != 403, (method, path)
