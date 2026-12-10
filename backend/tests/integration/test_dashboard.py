"""MU-059 (MU-041, MU-042, MU-043): one dashboard per role, counts against fixtures."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog, Student
from tests.integration.conftest import People
from tests.integration.test_attendance import mark as mark_attendance
from tests.integration.test_notifications import homework, mistake
from tests.integration.test_progress import record as record_lesson

API = "/api/v1"
TODAY = datetime.now(UTC).date()


def day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


def dashboard(client: TestClient, headers: dict[str, str], **params: Any) -> Any:
    return client.get(
        f"{API}/dashboard", params={"on": TODAY.isoformat(), **params}, headers=headers
    )


def revise(client: TestClient, people: People, student: uuid.UUID, *days: int) -> list[Any]:
    items = [{"scheduled_for": day(d), "page_from": 1} for d in days]
    response = client.post(
        f"{API}/students/{student}/revisions", json={"items": items}, headers=people.muallim
    )
    result: list[Any] = response.json()["items"]
    return result


def archive(client: TestClient, people: People, student: uuid.UUID) -> None:
    client.patch(
        f"{API}/students/{student}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )


# --- Muallim (MU-041) -------------------------------------------------------------------------


def test_muallim_counts_the_class(client: TestClient, people: People) -> None:
    homework(client, people, people.child_a, due_on=day(0))
    late = homework(client, people, people.child_b, due_on=day(0), assigned_on=day(-3))
    client.patch(
        f"{API}/students/{people.child_b}/homework/{late['id']}",
        json={"due_on": day(-1)},
        headers=people.muallim,
    )
    reviewed = homework(client, people, people.child_a, due_on=day(0))
    client.patch(
        f"{API}/students/{people.child_a}/homework/{reviewed['id']}",
        json={"status": "completed"},
        headers=people.muallim,
    )
    revise(client, people, people.child_a, -2, 0, 3)
    mistake(client, people, people.child_a)
    mistake(client, people, people.child_b, severity="minor")
    mark_attendance(
        client, people, [{"student_id": str(people.child_a), "status": "absent"}], day(0)
    )

    body = dashboard(client, people.muallim).json()
    assert body["role"] == "muallim"
    assert body["students"] == {"active": 2, "paused": 0}
    assert body["attendance"] == {
        "expected": 2,
        "marked": 1,
        "present": 0,
        "absent": 1,
        "late": 0,
        "excused": 0,
    }
    assert body["homework"] == {"today": 1, "overdue": 1}
    assert body["revision"] == {"today": 1, "overdue": 1}
    assert body["mistakes"] == {"open": 2, "open_major": 1}


def test_archived_students_drop_out_of_the_counts(client: TestClient, people: People) -> None:
    homework(client, people, people.child_b, due_on=day(0))
    mistake(client, people, people.child_b)
    revise(client, people, people.child_b, 0)
    archive(client, people, people.child_b)

    body = dashboard(client, people.muallim).json()
    assert body["students"] == {"active": 1, "paused": 0}
    assert body["homework"] == body["revision"] == {"today": 0, "overdue": 0}
    assert body["mistakes"] == {"open": 0, "open_major": 0}
    assert body["attendance"]["expected"] == 1


def test_recent_work_merges_repeats(client: TestClient, people: People) -> None:
    record_lesson(client, people, people.child_a)
    revise(client, people, people.child_a, 0, 1, 2)
    mark_attendance(
        client,
        people,
        [
            {"student_id": str(people.child_a), "status": "present"},
            {"student_id": str(people.child_b), "status": "present"},
        ],
        day(0),
    )
    recent = dashboard(client, people.muallim).json()["recent"]
    lines = [(r["action"], r["entity_type"], r["student_name"], r["count"]) for r in recent]
    assert lines == [
        ("create", "attendance_record", None, 2),
        ("create", "revision", "Aisha Khan", 3),
        ("create", "progress_entry", "Aisha Khan", 1),
    ]


def test_recent_work_is_limited_and_skips_account_events(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    with session_factory() as db:
        db.add(AuditLog(action="login", entity_type="user", entity_id=None))
        db.commit()
    for name in ("A", "B", "C", "D", "E", "F", "G", "H", "I"):
        client.post(
            f"{API}/students",
            json={"full_name": f"Student {name}", "enrolled_on": "2026-01-01"},
            headers=people.muallim,
        )
    for student in (people.child_a, people.child_b) * 5:
        homework(client, people, student)
    recent = dashboard(client, people.muallim).json()["recent"]
    assert len(recent) == 8
    assert {r["entity_type"] for r in recent} == {"homework"}


# --- parent and student (MU-042, MU-043) --------------------------------------------------------


def test_parent_sees_the_first_child_without_private_fields(
    client: TestClient, people: People
) -> None:
    record_lesson(client, people, people.child_a, entry_date=day(-40))
    newest = record_lesson(client, people, people.child_a).json()
    voided = record_lesson(client, people, people.child_a).json()
    client.post(
        f"{API}/students/{people.child_a}/progress/{voided['id']}/void",
        json={"reason": "Twice"},
        headers=people.muallim,
    )
    later = homework(client, people, people.child_a, due_on=day(5))
    soon = homework(client, people, people.child_a, due_on=day(1))
    mistake(client, people, people.child_a)
    revise(client, people, people.child_a, -1, 2)
    mark_attendance(
        client, people, [{"student_id": str(people.child_a), "status": "present"}], day(0)
    )

    body = dashboard(client, people.parent).json()
    assert body["role"] == "parent"
    assert body["student"] == {
        "id": str(people.child_a),
        "full_name": "Aisha Khan",
        "status": "active",
    }
    assert next(lesson["id"] for lesson in body["latest_lessons"]) == newest["id"]
    assert voided["id"] not in [lesson["id"] for lesson in body["latest_lessons"]]
    assert body["lessons_last_30"] == 1
    assert [item["id"] for item in body["next_homework"]] == [soon["id"], later["id"]]
    assert (body["homework_pending"], body["homework_overdue"]) == (2, 0)
    assert body["mistakes"] == {"open": 1, "open_major": 1}
    assert body["revision_overdue"] == 1
    assert [r["scheduled_for"] for r in body["next_revision"]] == [day(-1), day(2)]
    assert body["attendance_month"]["present"] == body["attendance_month"]["marked"] == 1
    for section in ("latest_lessons", "next_homework", "next_revision"):
        for item in body[section]:
            assert "recorded_by" not in item
            assert "voided_at" not in item


def test_pc5_parent_only_sees_linked_children(client: TestClient, people: People) -> None:
    assert dashboard(client, people.parent, student_id=str(people.child_b)).status_code == 404
    assert dashboard(client, people.parent, student_id=str(people.child_a)).status_code == 200
    assert dashboard(client, people.other_parent).status_code == 404  # no children


def test_student_sees_only_themself(client: TestClient, people: People) -> None:
    body = dashboard(client, people.student).json()
    assert (body["role"], body["student"]["id"]) == ("student", str(people.child_a))
    assert dashboard(client, people.student, student_id=str(people.child_b)).status_code == 404


def test_a_parent_keeps_seeing_an_archived_child(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    archive(client, people, people.child_a)
    body = dashboard(client, people.parent).json()
    assert body["student"]["status"] == "left"
    with session_factory() as db:
        assert db.get(Student, people.child_a) is not None


def test_signed_out_users_get_nothing(client: TestClient) -> None:
    assert client.get(f"{API}/dashboard").status_code == 401
