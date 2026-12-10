"""MU-061 review: every read route is classified, and student data stays in scope.

GET routes are discovered from the app, so a new read route fails here until it is placed
in one of the groups below and checked.
"""

import re
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.integration.conftest import People
from tests.integration.test_notifications import homework, mistake
from tests.integration.test_progress import record as record_lesson
from tests.integration.test_revision import one as revise
from tests.routes import api_routes

API = "/api/v1"
PUBLIC = {"/health"}
# Every signed-in user; each answers with their own scope (tested per feature).
OWN_SCOPE = {
    "/auth/me",
    # Books are teaching material for everyone signed in (MU-070); page images need the
    # book's signed page token instead (tested in test_books.py).
    "/books",
    "/books/{book_id}",
    "/books/{book_id}/pages/{page}",
    "/dashboard",
    "/meeting-invitations/open",
    "/notifications",
    "/notifications/unread-count",
    "/quran/surahs",
    "/subjects",
    "/students",
}
MUALLIM_ONLY = {
    "/attendance",
    "/audit-logs",
    "/homework/due",
    "/parents",
    "/parents/{parent_id}",
    "/reports/class",
    "/revisions/due",
    "/students/{student_id}/parents",
    # The saved meeting link (MU-069); families see it only in an open invitation.
    "/students/{student_id}/meeting-room",
}
STUDENT_PREFIX = "/students/{student_id}"


def get_routes(app: FastAPI) -> set[str]:
    return {path for path, methods in api_routes(app) if "GET" in methods}


def _discovered() -> list[str]:
    settings = Settings(env="test", database_url="postgresql+psycopg://x@localhost/x_test")
    return sorted(get_routes(create_app(settings)))


def scoped(path: str) -> bool:
    return path.startswith(STUDENT_PREFIX) and path not in MUALLIM_ONLY


def test_every_read_route_is_classified() -> None:
    unclassified = [
        path
        for path in _discovered()
        if path not in PUBLIC | OWN_SCOPE | MUALLIM_ONLY and not scoped(path)
    ]
    assert unclassified == []


@pytest.mark.parametrize("path", sorted(MUALLIM_ONLY))
@pytest.mark.parametrize("role", ["parent", "student"])
def test_muallim_only_reads_refuse_families(
    client: TestClient, people: People, role: str, path: str
) -> None:
    url = API + re.sub(r"\{[^}]+\}", str(people.muallim_id), path)
    assert client.get(url, headers=people.as_role(role)).status_code == 403


@pytest.mark.parametrize("path", [p for p in _discovered() if p not in PUBLIC])
def test_reads_need_a_signed_in_user(client: TestClient, path: str) -> None:
    url = API + re.sub(r"\{[^}]+\}", "00000000-0000-4000-8000-000000000000", path)
    assert client.get(url).status_code == 401


@pytest.fixture
def items(client: TestClient, people: People) -> dict[str, Any]:
    """One record of each kind for Aisha (child_a), to fill the item IDs in paths."""
    return {
        "entry_id": record_lesson(client, people, people.child_a).json()["id"],
        "homework_id": homework(client, people, people.child_a)["id"],
        "mistake_id": mistake(client, people, people.child_a)["id"],
        "revision_id": revise(client, people, people.child_a)["id"],
    }


def url_for(path: str, student: object, items: dict[str, Any]) -> str:
    def fill(match: re.Match[str]) -> str:
        name = match.group(1)
        return str(student) if name == "student_id" else str(items[name])

    return API + re.sub(r"\{([^}]+)\}", fill, path)


@pytest.mark.parametrize("path", [p for p in _discovered() if scoped(p)])
def test_student_data_stays_in_scope(
    client: TestClient, people: People, items: dict[str, Any], path: str
) -> None:
    own = url_for(path, people.child_a, items)
    other = url_for(path, people.child_b, items)
    # The linked parent and the student themself may read it...
    for role in ("parent", "student"):
        response = client.get(own, headers=people.as_role(role))
        assert response.status_code == 200, (role, path, response.text)
    # ...nobody else: an unlinked parent, or either of them for another child (PC2/S2).
    assert client.get(own, headers=people.other_parent).status_code == 404
    for role in ("parent", "student"):
        assert client.get(other, headers=people.as_role(role)).status_code == 404, (role, path)
    assert client.get(own, headers=people.muallim).status_code == 200
