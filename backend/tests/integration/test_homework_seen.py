"""MU-065: a linked parent marks homework as seen; the Muallim sees who and when."""

import uuid
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog
from tests.integration.conftest import People
from tests.integration.test_homework import assign, url


def seen(client: TestClient, people: People, role: str, item: dict[str, str]) -> Any:
    return client.post(
        url(uuid.UUID(item["student_id"]), f"/{item['id']}/seen"), headers=people.as_role(role)
    )


def test_parent_marks_homework_seen_once_and_the_muallim_sees_who(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    item = assign(client, people, people.child_a).json()
    assert item["seen_at"] is None
    assert item["seen_by_name"] is None

    first = seen(client, people, "parent", item)
    assert first.status_code == 200
    body = first.json()
    assert body["seen_at"] is not None
    assert "seen_by_name" not in body  # parents get the public view
    again = seen(client, people, "parent", item)
    assert again.json()["seen_at"] == body["seen_at"]

    muallim_view = client.get(url(people.child_a, f"/{item['id']}"), headers=people.muallim)
    assert muallim_view.json()["seen_at"] == body["seen_at"]
    assert muallim_view.json()["seen_by_name"] == "Test Person"
    listed = client.get(url(people.child_a), headers=people.muallim).json()["items"]
    assert listed[0]["seen_by_name"] == "Test Person"
    with session_factory() as db:
        actions = db.scalars(
            select(AuditLog.action).where(AuditLog.entity_id == uuid.UUID(item["id"]))
        ).all()
    assert actions.count("mark_seen") == 1


def test_only_a_linked_parent_can_mark_it_seen(client: TestClient, people: People) -> None:
    item = assign(client, people, people.child_a).json()
    assert seen(client, people, "student", item).status_code == 403
    assert seen(client, people, "muallim", item).status_code == 403
    assert seen(client, people, "other_parent", item).status_code == 404
    other_child = assign(client, people, people.child_b).json()
    assert seen(client, people, "parent", other_child).status_code == 404
    unknown = {**item, "id": str(uuid.uuid4())}
    assert seen(client, people, "parent", unknown).status_code == 404


def test_voided_homework_cannot_be_marked_seen(client: TestClient, people: People) -> None:
    item = assign(client, people, people.child_a).json()
    client.post(
        url(people.child_a, f"/{item['id']}/void"),
        json={"reason": "Wrong student"},
        headers=people.muallim,
    )
    assert seen(client, people, "parent", item).status_code == 404
