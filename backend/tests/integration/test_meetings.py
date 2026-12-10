"""MU-069: each student's meeting link, invitations, and who can see the link."""

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session, sessionmaker

from app.models import (
    AuditLog,
    MeetingInvitation,
    Notification,
    NotificationType,
    Student,
    StudentStatus,
)
from tests.integration.conftest import People
from tests.integration.test_push import FakeSender, register, sender  # noqa: F401 - fixture

API = "/api/v1"
ZOOM = {"provider": "zoom", "join_url": "https://us02web.zoom.us/j/81234567890?pwd=AbC123"}
MEET = {"provider": "google_meet", "join_url": "https://meet.google.com/abc-defg-hij"}


def room_url(student: uuid.UUID) -> str:
    return f"{API}/students/{student}/meeting-room"


def invitations(student: uuid.UUID, rest: str = "") -> str:
    return f"{API}/students/{student}/meeting-invitations{rest}"


def set_room(client: TestClient, people: People, student: uuid.UUID, body: Any = None) -> Any:
    return client.put(room_url(student), json=body or ZOOM, headers=people.muallim)


def invite(client: TestClient, people: People, student: uuid.UUID, **body: Any) -> Any:
    return client.post(invitations(student), json=body, headers=people.muallim)


def open_for(client: TestClient, people: People, role: str, student: uuid.UUID) -> Any:
    return client.get(invitations(student, "/open"), headers=people.as_role(role))


def mine(client: TestClient, people: People, role: str) -> list[dict[str, Any]]:
    response = client.get(f"{API}/meeting-invitations/open", headers=people.as_role(role))
    assert response.status_code == 200
    items: list[dict[str, Any]] = response.json()
    return items


def joined(client: TestClient, people: People, role: str, student: uuid.UUID, item: Any) -> Any:
    return client.post(invitations(student, f"/{item['id']}/joined"), headers=people.as_role(role))


def issues(response: Any) -> list[tuple[str, str]]:
    return [(d["field"], d["issue"]) for d in response.json()["error"]["details"]]


# --- the link ----------------------------------------------------------------------------------


def test_the_muallim_saves_changes_and_removes_a_link(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    assert client.get(room_url(people.child_a), headers=people.muallim).json() is None
    saved = set_room(client, people, people.child_a)
    assert saved.status_code == 200
    assert saved.json()["provider"] == "zoom"
    assert saved.json()["join_url"] == ZOOM["join_url"]
    changed = set_room(client, people, people.child_a, MEET)
    assert changed.json()["join_url"] == MEET["join_url"]
    assert client.get(room_url(people.child_a), headers=people.muallim).json()["provider"] == (
        "google_meet"
    )

    assert client.delete(room_url(people.child_a), headers=people.muallim).status_code == 204
    assert client.get(room_url(people.child_a), headers=people.muallim).json() is None
    assert client.delete(room_url(people.child_a), headers=people.muallim).status_code == 404

    with session_factory() as db:
        entries = db.scalars(
            select(AuditLog)
            .where(AuditLog.entity_type == "meeting_room")
            .order_by(AuditLog.created_at)
        ).all()
    assert [e.action for e in entries] == ["create", "update", "delete"]
    assert entries[1].changes == {
        "before": {"provider": "zoom", "meeting": "zoom:j:81234567890"},
        "after": {"provider": "google_meet", "meeting": "meet:abc-defg-hij"},
    }
    # The link itself (with its passcode) is never in the audit log.
    assert all("AbC123" not in str(e.changes) for e in entries)


def test_a_meeting_belongs_to_one_student(client: TestClient, people: People) -> None:
    set_room(client, people, people.child_a)
    same_meeting = {**ZOOM, "join_url": "https://zoom.us/j/81234567890?pwd=Other"}
    refused = set_room(client, people, people.child_b, same_meeting)
    assert refused.status_code == 422
    assert issues(refused) == [
        ("join_url", "This meeting is already another student's link. Use a different one.")
    ]
    assert "Aisha" not in refused.text
    # Saving it again for the same student is fine; another meeting for Bilal too.
    assert set_room(client, people, people.child_a, same_meeting).status_code == 200
    other = {**ZOOM, "join_url": "https://zoom.us/j/99999999999"}
    assert set_room(client, people, people.child_b, other).status_code == 200


def test_only_real_meeting_links_are_saved(client: TestClient, people: People) -> None:
    wrong = set_room(client, people, people.child_a, {**MEET, "join_url": ZOOM["join_url"]})
    assert wrong.status_code == 422
    assert issues(wrong) == [("join_url", "Paste a Google Meet meeting link.")]
    unknown = set_room(client, people, people.child_a, {"provider": "teams", "join_url": "x"})
    assert unknown.status_code == 422
    missing = client.put(room_url(uuid.uuid4()), json=ZOOM, headers=people.muallim)
    assert missing.status_code == 404


def test_families_never_read_the_saved_link(client: TestClient, people: People) -> None:
    set_room(client, people, people.child_a)
    for role in ("parent", "student"):
        response = client.get(room_url(people.child_a), headers=people.as_role(role))
        assert response.status_code == 403
    # Without an invitation there is nothing to see.
    assert open_for(client, people, "student", people.child_a).json() is None
    assert mine(client, people, "parent") == []


# --- invitations -------------------------------------------------------------------------------


def test_an_invitation_tells_the_family_without_the_link(
    client: TestClient,
    people: People,
    session_factory: sessionmaker[Session],
    sender: FakeSender,  # noqa: F811 - fixture
) -> None:
    register(client, people.parent)
    set_room(client, people, people.child_a)
    sent = invite(client, people, people.child_a)
    assert sent.status_code == 201
    item = sent.json()
    assert item["join_url"] == ZOOM["join_url"]
    assert item["student_name"] == "Aisha Khan"
    assert item["ended_at"] is None
    assert item["joined_at"] is None
    minutes = datetime.fromisoformat(item["expires_at"]) - datetime.fromisoformat(item["sent_at"])
    assert minutes == timedelta(minutes=60)

    with session_factory() as db:
        told = db.scalars(
            select(Notification).where(Notification.type == NotificationType.MEETING_INVITATION)
        ).all()
    assert len(told) == 2  # the parent and the student's login
    assert {n.title for n in told} == {"Online class for Aisha Khan"}
    assert "Zoom class" in told[0].body
    assert "60 minutes" in told[0].body
    assert all("zoom.us" not in n.body and "AbC123" not in n.body for n in told)
    assert [m.body for m in sender.sent] == ["Online class for Aisha Khan"]
    assert all("zoom.us" not in str(m) for m in sender.sent)
    assert sender.sent[0].data == {"type": "meeting_invitation", "student_id": str(people.child_a)}


def test_invitations_need_a_link_a_current_student_and_a_sensible_length(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    no_link = invite(client, people, people.child_a)
    assert no_link.status_code == 422
    assert issues(no_link) == [("join_url", "Add a meeting link for this student first.")]
    set_room(client, people, people.child_a)
    assert invite(client, people, people.child_a, minutes=14).status_code == 422
    assert invite(client, people, people.child_a, minutes=181).status_code == 422
    longest = invite(client, people, people.child_a, minutes=180).json()
    span = datetime.fromisoformat(longest["expires_at"]) - datetime.fromisoformat(
        longest["sent_at"]
    )
    assert span == timedelta(minutes=180)

    with session_factory() as db:
        db.execute(
            update(Student)
            .where(Student.id == people.child_a)
            .values(status=StudentStatus.LEFT, left_on=date(2026, 12, 1))
        )
        db.commit()
    archived = invite(client, people, people.child_a)
    assert archived.status_code == 422
    assert issues(archived) == [("student", "Aisha Khan is archived.")]
    # An archived student's family no longer sees an open class.
    assert mine(client, people, "student") == []
    assert set_room(client, people, people.child_a).status_code == 422


def test_a_new_invitation_replaces_the_open_one(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    set_room(client, people, people.child_a)
    first = invite(client, people, people.child_a).json()
    set_room(client, people, people.child_a, MEET)
    second = invite(client, people, people.child_a, minutes=30).json()
    assert second["id"] != first["id"]
    assert second["provider"] == "google_meet"
    current = open_for(client, people, "student", people.child_a).json()
    assert current["id"] == second["id"]
    assert current["join_url"] == MEET["join_url"]
    with session_factory() as db:
        old = db.get(MeetingInvitation, uuid.UUID(first["id"]))
        assert old is not None
        assert old.ended_at is not None
        # Only the new invitation's notifications are left.
        about = db.scalars(
            select(Notification.entity_id).where(
                Notification.type == NotificationType.MEETING_INVITATION
            )
        ).all()
    assert set(about) == {uuid.UUID(second["id"])}
    assert joined(client, people, "student", people.child_a, first).status_code == 409


def test_only_that_student_and_their_parents_see_the_link(
    client: TestClient, people: People
) -> None:
    set_room(client, people, people.child_a)
    set_room(client, people, people.child_b, {**ZOOM, "join_url": "https://zoom.us/j/99999999999"})
    aisha = invite(client, people, people.child_a).json()
    bilal = invite(client, people, people.child_b).json()

    for role in ("student", "parent"):
        seen = open_for(client, people, role, people.child_a).json()
        assert seen["join_url"] == ZOOM["join_url"]
        assert "ended_at" not in seen  # the family view
        assert [item["id"] for item in mine(client, people, role)] == [aisha["id"]]
        assert open_for(client, people, role, people.child_b).status_code == 404
        assert joined(client, people, role, people.child_b, bilal).status_code == 404
    assert open_for(client, people, "other_parent", people.child_a).status_code == 404
    assert mine(client, people, "other_parent") == []
    assert {item["id"] for item in mine(client, people, "muallim")} == {aisha["id"], bilal["id"]}
    assert open_for(client, people, "muallim", people.child_a).json()["ended_at"] is None


def test_the_muallim_ends_an_invitation(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    set_room(client, people, people.child_a)
    item = invite(client, people, people.child_a).json()
    ended = client.post(invitations(people.child_a, f"/{item['id']}/end"), headers=people.muallim)
    assert ended.status_code == 200
    assert ended.json()["ended_at"] is not None
    assert open_for(client, people, "student", people.child_a).json() is None
    assert mine(client, people, "parent") == []
    again = client.post(invitations(people.child_a, f"/{item['id']}/end"), headers=people.muallim)
    assert again.status_code == 409
    assert joined(client, people, "parent", people.child_a, item).status_code == 409
    wrong_student = client.post(
        invitations(people.child_b, f"/{item['id']}/end"), headers=people.muallim
    )
    assert wrong_student.status_code == 404
    with session_factory() as db:
        left = db.scalars(
            select(Notification).where(Notification.type == NotificationType.MEETING_INVITATION)
        ).all()
    assert left == []


def test_removing_the_link_ends_the_open_invitation(client: TestClient, people: People) -> None:
    set_room(client, people, people.child_a)
    invite(client, people, people.child_a)
    client.delete(room_url(people.child_a), headers=people.muallim)
    assert open_for(client, people, "student", people.child_a).json() is None


def test_an_expired_invitation_shows_nothing(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    set_room(client, people, people.child_a)
    item = invite(client, people, people.child_a).json()
    with session_factory() as db:
        db.execute(
            update(MeetingInvitation)
            .where(MeetingInvitation.id == uuid.UUID(item["id"]))
            .values(
                sent_at=datetime.now(UTC) - timedelta(hours=2),
                expires_at=datetime.now(UTC) - timedelta(hours=1),
            )
        )
        db.commit()
    assert open_for(client, people, "student", people.child_a).json() is None
    assert open_for(client, people, "muallim", people.child_a).json() is None
    assert mine(client, people, "student") == []
    assert joined(client, people, "student", people.child_a, item).status_code == 409
    end = client.post(invitations(people.child_a, f"/{item['id']}/end"), headers=people.muallim)
    assert end.status_code == 409
    # A new invitation still works (the expired one is closed on the way).
    assert invite(client, people, people.child_a).status_code == 201


# --- joining -----------------------------------------------------------------------------------


def test_joining_is_recorded_once_and_the_muallim_sees_it(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    set_room(client, people, people.child_a)
    item = invite(client, people, people.child_a).json()
    first = joined(client, people, "student", people.child_a, item)
    assert first.status_code == 200
    assert first.json()["joined_at"] is not None
    assert (
        joined(client, people, "parent", people.child_a, item).json()["joined_at"]
        == (first.json()["joined_at"])
    )
    seen = open_for(client, people, "muallim", people.child_a).json()
    assert seen["joined_at"] == first.json()["joined_at"]
    assert seen["joined_by_name"] == "Test Person"
    with session_factory() as db:
        actions = db.scalars(
            select(AuditLog.action).where(AuditLog.entity_id == uuid.UUID(item["id"]))
        ).all()
    assert sorted(actions) == ["create", "join"]


def test_only_the_family_can_join(client: TestClient, people: People) -> None:
    set_room(client, people, people.child_a)
    item = invite(client, people, people.child_a).json()
    muallim = joined(client, people, "muallim", people.child_a, item)
    assert muallim.status_code == 403
    assert joined(client, people, "other_parent", people.child_a, item).status_code == 404
    unknown = {"id": str(uuid.uuid4())}
    assert joined(client, people, "student", people.child_a, unknown).status_code == 404


# --- which students have a meeting (MU-076) -----------------------------------------------------


def test_the_muallim_sees_which_meeting_app_each_student_uses(
    client: TestClient, people: People
) -> None:
    set_room(client, people, people.child_a)
    set_room(client, people, people.child_b, MEET)

    listed = client.get(f"{API}/students", headers=people.muallim).json()["items"]
    by_id = {item["id"]: item for item in listed}
    assert by_id[str(people.child_a)]["meeting_provider"] == "zoom"
    assert by_id[str(people.child_b)]["meeting_provider"] == "google_meet"
    # Only which app: never the link itself.
    assert "join_url" not in by_id[str(people.child_a)]

    one = client.get(f"{API}/students/{people.child_a}", headers=people.muallim).json()
    assert one["meeting_provider"] == "zoom"

    client.delete(room_url(people.child_a), headers=people.muallim)
    one = client.get(f"{API}/students/{people.child_a}", headers=people.muallim).json()
    assert one["meeting_provider"] is None


def test_families_are_not_told_about_the_meeting_app(client: TestClient, people: People) -> None:
    set_room(client, people, people.child_a)
    for role in ("parent", "student"):
        items = client.get(f"{API}/students", headers=people.as_role(role)).json()["items"]
        assert items
        assert all("meeting_provider" not in item for item in items)
