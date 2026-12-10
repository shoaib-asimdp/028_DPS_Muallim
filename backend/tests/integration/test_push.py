"""MU-065: phones registered for push, and pushes sent after a save commits."""

import uuid
from collections.abc import Iterator, Sequence
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import NotificationType, PushDevice, Student, User
from app.services import notifications, privacy, push
from app.services.push import ExpoPushSender, PushMessage
from tests.integration.conftest import People
from tests.integration.test_homework import assign

API = "/api/v1"
TOKEN = "ExponentPushToken[abcdefghij123456]"
OTHER = "ExponentPushToken[zzzzzzzzzz999999]"


class FakeSender:
    def __init__(self) -> None:
        self.sent: list[PushMessage] = []

    def send(self, messages: Sequence[PushMessage]) -> None:
        self.sent.extend(messages)


@pytest.fixture
def sender(client: TestClient) -> Iterator[FakeSender]:
    """Turn push on with a fake sender (after the app is created, which turns it off)."""
    fake = FakeSender()
    push.configure(fake)
    yield fake
    push.configure(None)


def register(client: TestClient, headers: dict[str, str], token: str = TOKEN) -> Any:
    return client.put(f"{API}/devices", json={"token": token, "platform": "ios"}, headers=headers)


def tokens_of(session_factory: sessionmaker[Session]) -> dict[str, uuid.UUID]:
    with session_factory() as db:
        return {d.token: d.user_id for d in db.scalars(select(PushDevice))}


def user_id(session_factory: sessionmaker[Session], login_id: str) -> uuid.UUID:
    with session_factory() as db:
        found = db.scalar(select(User.id).where(User.login_id == login_id))
        assert found is not None
        return found


# --- devices ---------------------------------------------------------------------------


def test_a_phone_is_registered_once_and_moves_to_whoever_registers_it(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    assert register(client, people.parent).status_code == 204
    assert register(client, people.parent).status_code == 204
    assert tokens_of(session_factory) == {TOKEN: user_id(session_factory, "parent.a")}
    assert register(client, people.student).status_code == 204
    assert tokens_of(session_factory) == {TOKEN: user_id(session_factory, "student.a")}


def test_only_expo_tokens_and_known_platforms_are_accepted(
    client: TestClient, people: People
) -> None:
    bad = [
        {"token": "not-a-token", "platform": "ios"},
        {"token": TOKEN, "platform": "windows"},
        {"token": TOKEN, "platform": "ios", "user_id": str(uuid.uuid4())},
    ]
    for body in bad:
        response = client.put(f"{API}/devices", json=body, headers=people.parent)
        assert response.status_code == 422, body
    assert client.put(f"{API}/devices", json=bad[0]).status_code == 401


def test_removing_a_phone_only_removes_your_own(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    register(client, people.parent)
    register(client, people.student, OTHER)
    removed = client.post(f"{API}/devices/remove", json={"token": OTHER}, headers=people.parent)
    assert removed.status_code == 204
    assert set(tokens_of(session_factory)) == {TOKEN, OTHER}
    client.post(f"{API}/devices/remove", json={"token": TOKEN}, headers=people.parent)
    assert set(tokens_of(session_factory)) == {OTHER}


# --- sending ---------------------------------------------------------------------------


def test_new_homework_is_pushed_to_the_family_without_its_details(
    client: TestClient, people: People, sender: FakeSender
) -> None:
    register(client, people.parent)
    register(client, people.student, OTHER)
    register(client, people.other_parent, "ExponentPushToken[otherparent0001]")

    assign(client, people, people.child_a, instructions="Recite three times to a parent.")

    assert sorted(m.token for m in sender.sent) == sorted([TOKEN, OTHER])
    message = sender.sent[0]
    assert message.title == "Muallim"
    assert message.body == "Homework for Aisha Khan"
    assert message.data == {"type": "homework_assigned", "student_id": str(people.child_a)}
    assert "Recite" not in str(message.as_expo())


def test_nothing_is_pushed_when_the_save_is_rolled_back(
    people: People, session_factory: sessionmaker[Session], sender: FakeSender, client: TestClient
) -> None:
    register(client, people.parent)
    with session_factory() as db:
        student = db.get(Student, people.child_a)
        assert student is not None
        notifications.notify(
            db, student, NotificationType.GENERAL, "Hello", "Body", entity_type=None, entity_id=None
        )
        db.rollback()
        assert sender.sent == []
        notifications.notify(
            db, student, NotificationType.GENERAL, "Hello", "Body", entity_type=None, entity_id=None
        )
        db.commit()
    assert [m.token for m in sender.sent] == [TOKEN]


def test_push_is_off_unless_configured(
    client: TestClient, people: People, sender: FakeSender
) -> None:
    register(client, people.parent)
    assign(client, people, people.child_a)
    assert len(sender.sent) == 1
    push.configure(None)
    assign(client, people, people.child_a)
    assert len(sender.sent) == 1


def test_expo_sender_batches_and_forgets_unregistered_phones(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    register(client, people.parent)
    register(client, people.student, OTHER)
    posted: list[int] = []

    def post(batch: list[dict[str, Any]]) -> dict[str, Any]:
        posted.append(len(batch))
        if len(posted) == 2:
            raise OSError("push service down")  # logged; the other batches still go
        return {
            "data": [
                {"status": "error", "details": {"error": "DeviceNotRegistered"}}
                if item["to"] == OTHER
                else {"status": "ok", "id": "r"}
                for item in batch
            ]
        }

    expo = ExpoPushSender(session_factory, post=post)
    messages = [PushMessage(TOKEN, "Muallim", "x", {}) for _ in range(249)]
    expo.deliver([*messages, PushMessage(OTHER, "Muallim", "x", {})])

    assert posted == [100, 100, 50]
    assert set(tokens_of(session_factory)) == {TOKEN}


def test_deleting_a_family_removes_their_phones(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    register(client, people.parent)
    register(client, people.student, OTHER)
    with session_factory() as db:
        privacy.delete_student(db, privacy.plan_deletion(db, people.child_a))
        db.commit()
    assert tokens_of(session_factory) == {}


def test_signing_out_everywhere_stops_pushes_to_every_phone(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    register(client, people.parent)
    register(client, people.student, OTHER)
    response = client.post(
        f"{API}/auth/logout?all=true", json={"refresh_token": "x" * 43}, headers=people.parent
    )
    assert response.status_code == 204
    assert set(tokens_of(session_factory)) == {OTHER}
