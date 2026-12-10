"""MU-058 (MU-039, MU-040): who is told about what, in the same transaction; own list (S4)."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.models import Notification, ProgressEntry, Student, StudentStatus, User
from app.services import notifications as service
from app.services.notifications import DASH
from tests.integration.conftest import People
from tests.integration.test_attendance import lesson
from tests.integration.test_attendance import mark as mark_attendance
from tests.integration.test_progress import record as record_lesson
from tests.integration.test_progress import subject_id

API = "/api/v1"
TODAY = datetime.now(UTC).date()


def day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


def mine(client: TestClient, headers: dict[str, str], **params: Any) -> list[dict[str, Any]]:
    response = client.get(f"{API}/notifications", params=params, headers=headers)
    assert response.status_code == 200
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def kinds(client: TestClient, headers: dict[str, str]) -> list[str]:
    return [item["type"] for item in mine(client, headers)]


def unread(client: TestClient, headers: dict[str, str]) -> int:
    count: int = client.get(f"{API}/notifications/unread-count", headers=headers).json()["count"]
    return count


def count(session_factory: sessionmaker[Session]) -> int:
    with session_factory() as db:
        return db.scalar(select(func.count()).select_from(Notification)) or 0


def homework(client: TestClient, people: People, student: uuid.UUID, **body: Any) -> Any:
    payload = {"title": "Learn Surah Al-Mulk 1-5", "due_on": day(3), **body}
    return client.post(
        f"{API}/students/{student}/homework", json=payload, headers=people.muallim
    ).json()


def mistake(client: TestClient, people: People, student: uuid.UUID, **body: Any) -> Any:
    payload = {
        "category": "tajweed",
        "severity": "major",
        "description": "Ghunnah not held",
        "noticed_on": day(-3),
        "surah_from": 78,
        "ayah_from": 4,
        **body,
    }
    return client.post(
        f"{API}/students/{student}/mistakes", json=payload, headers=people.muallim
    ).json()


# --- events and recipients (MU-039) ---------------------------------------------------------


def test_a_lesson_tells_linked_parents_and_the_student_only(
    client: TestClient, people: People
) -> None:
    entry = record_lesson(client, people, people.child_a).json()

    for headers in (people.parent, people.student):
        [note] = mine(client, headers)
        assert note["type"] == "progress_recorded"
        assert note["title"] == "New lesson for Aisha Khan"
        assert note["body"] == (
            f"Hifz · Sabaq · Al-Baqarah 1{DASH}5 · completed · rated 4/5 · "
            + service.day_text(TODAY)
        )
        assert (note["student_id"], note["entity_type"], note["entity_id"]) == (
            str(people.child_a),
            "progress_entry",
            entry["id"],
        )
        assert note["read_at"] is None
    assert mine(client, people.other_parent) == []
    assert mine(client, people.muallim) == []


def test_text_never_contains_private_notes(client: TestClient, people: People) -> None:
    record_lesson(client, people, people.child_a, remarks="Needs help with makharij")
    mistake(client, people, people.child_a)
    for note in mine(client, people.parent):
        assert "Needs help with makharij" not in note["title"] + note["body"]


def test_bulk_lessons_notify_each_family(client: TestClient, people: People) -> None:
    hifz = subject_id(client, people)
    response = client.post(
        f"{API}/progress/bulk",
        json={"entries": [lesson(people.child_a, hifz), lesson(people.child_b, hifz)]},
        headers=people.muallim,
    )
    assert response.status_code == 201
    assert kinds(client, people.parent) == ["progress_recorded"]
    assert kinds(client, people.student) == ["progress_recorded"]


def test_homework_assigned_and_first_review(client: TestClient, people: People) -> None:
    item = homework(client, people, people.child_a)
    assert mine(client, people.parent)[0]["body"] == (
        f"Learn Surah Al-Mulk 1-5 · due {service.day_text(TODAY + timedelta(days=3))}"
    )
    url = f"{API}/students/{people.child_a}/homework/{item['id']}"
    client.patch(url, json={"status": "completed", "quality_rating": 5}, headers=people.muallim)
    client.patch(url, json={"review_remarks": "Well done"}, headers=people.muallim)
    client.patch(url, json={"status": "incomplete"}, headers=people.muallim)

    notes = mine(client, people.student)
    assert [n["type"] for n in notes] == ["homework_reviewed", "homework_assigned"]
    assert notes[0]["body"] == "Learn Surah Al-Mulk 1-5 · completed · rated 5/5"


def test_homework_for_several_students_reaches_each_family(
    client: TestClient, people: People
) -> None:
    response = client.post(
        f"{API}/homework",
        json={
            "title": "Revise Juz Amma",
            "due_on": day(2),
            "student_ids": [str(people.child_a), str(people.child_b)],
        },
        headers=people.muallim,
    )
    assert response.status_code == 201
    assert kinds(client, people.parent) == ["homework_assigned"]
    assert mine(client, people.other_parent) == []


def test_only_major_mistakes_and_corrections_are_announced(
    client: TestClient, people: People
) -> None:
    mistake(client, people, people.child_a, severity="minor")
    assert mine(client, people.parent) == []

    item = mistake(client, people, people.child_a, description="Madd too short")
    note = mine(client, people.parent)[0]
    assert note["title"] == "Major mistake to work on for Aisha Khan"
    assert note["body"] == "Tajweed · An-Naba 4 · Madd too short"

    checks = f"{API}/students/{people.child_a}/mistakes/{item['id']}/corrections"
    for result in ("improving", "corrected", "corrected"):
        client.post(checks, json={"result": result, "checked_on": day(-1)}, headers=people.muallim)
    assert kinds(client, people.student) == ["mistake_corrected", "mistake_recorded"]


def test_absence_tells_parents_once(client: TestClient, people: People) -> None:
    absent = [{"student_id": str(people.child_a), "status": "absent"}]
    mark_attendance(client, people, absent)
    mark_attendance(client, people, absent)  # saved again: no second message
    mark_attendance(client, people, [{"student_id": str(people.child_a), "status": "present"}])

    [note] = mine(client, people.parent)
    assert (note["type"], note["title"]) == ("absence_recorded", "Aisha Khan was absent")
    assert note["body"] == f"Marked absent on {service.day_text(TODAY - timedelta(days=1))}."
    assert mine(client, people.student) == []


def test_revision_tells_the_student_once_per_batch(client: TestClient, people: People) -> None:
    items = [{"scheduled_for": day(n), "page_from": n + 1} for n in range(3)]
    client.post(
        f"{API}/students/{people.child_a}/revisions",
        json={"items": items},
        headers=people.muallim,
    )
    [note] = mine(client, people.student)
    assert note["type"] == "revision_due"
    assert note["body"] == (
        f"3 revisions from {service.day_text(TODAY)} to "
        f"{service.day_text(TODAY + timedelta(days=2))}"
    )
    assert mine(client, people.parent) == []


def test_archived_students_and_inactive_accounts_are_not_told(
    session_factory: sessionmaker[Session], people: People
) -> None:
    with session_factory() as db:
        student = db.get(Student, people.child_a)
        assert student is not None
        assert len(service.recipients(db, student)) == 2
        parent = db.scalar(select(User).where(User.login_id == "parent.a"))
        assert parent is not None
        parent.is_active = False
        db.flush()
        assert service.recipients(db, student) == [student.user_id]
        student.status = StudentStatus.LEFT
        assert service.recipients(db, student) == []
        db.rollback()


def test_a_failed_save_leaves_no_notification(
    client: TestClient,
    people: People,
    session_factory: sessionmaker[Session],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    original = service.lesson_recorded

    def then_fail(*args: Any) -> None:
        original(*args)
        raise RuntimeError("disk full")

    monkeypatch.setattr(service, "lesson_recorded", then_fail)
    assert record_lesson(client, people, people.child_a).status_code == 500
    assert count(session_factory) == 0
    with session_factory() as db:
        assert db.scalar(select(func.count()).select_from(ProgressEntry)) == 0


def test_voiding_withdraws_the_notifications(client: TestClient, people: People) -> None:
    entry = record_lesson(client, people, people.child_a).json()
    item = mistake(client, people, people.child_a)
    client.post(
        f"{API}/students/{people.child_a}/progress/{entry['id']}/void",
        json={"reason": "Wrong student"},
        headers=people.muallim,
    )
    assert kinds(client, people.parent) == ["mistake_recorded"]
    client.post(
        f"{API}/students/{people.child_a}/mistakes/{item['id']}/void",
        json={"reason": "Recorded twice"},
        headers=people.muallim,
    )
    assert mine(client, people.parent) == []


# --- reading your own (MU-040, S4) -------------------------------------------------------------


def test_unread_count_mark_one_and_mark_all(client: TestClient, people: People) -> None:
    record_lesson(client, people, people.child_a)
    homework(client, people, people.child_a)
    assert unread(client, people.parent) == 2
    first = mine(client, people.parent)[0]

    read = client.post(f"{API}/notifications/{first['id']}/read", headers=people.parent)
    assert read.status_code == 200
    read_at = read.json()["read_at"]
    assert read_at is not None
    again = client.post(f"{API}/notifications/{first['id']}/read", headers=people.parent)
    assert again.json()["read_at"] == read_at
    assert unread(client, people.parent) == 1
    assert [n["id"] for n in mine(client, people.parent, unread=True)] != [first["id"]]

    marked = client.post(f"{API}/notifications/read-all", headers=people.parent)
    assert marked.json() == {"updated": 1}
    assert unread(client, people.parent) == 0
    assert unread(client, people.student) == 2  # someone else's are untouched


def test_nobody_reads_or_marks_another_users_notification(
    client: TestClient, people: People
) -> None:
    record_lesson(client, people, people.child_a)
    theirs = mine(client, people.student)[0]
    for headers in (people.parent, people.other_parent, people.muallim):
        response = client.post(f"{API}/notifications/{theirs['id']}/read", headers=headers)
        assert response.status_code == 404
    assert unread(client, people.student) == 1


def test_signed_out_users_get_nothing(client: TestClient) -> None:
    assert client.get(f"{API}/notifications").status_code == 401
    assert client.post(f"{API}/notifications/read-all").status_code == 401
