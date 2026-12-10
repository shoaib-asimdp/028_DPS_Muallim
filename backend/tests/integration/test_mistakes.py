"""MU-056 (MU-030, MU-031, MU-035, MU-037): mistakes and correction checks."""

import uuid
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.models import (
    AuditLog,
    Mistake,
    MistakeCategory,
    MistakeCorrection,
    MistakeSeverity,
    MistakeStatus,
)
from app.services import mistakes as service
from tests.integration.conftest import People
from tests.integration.test_progress import record as record_lesson
from tests.integration.test_progress import subject_id

API = "/api/v1"
TODAY = date.today()
DAYS_AGO = [(TODAY - timedelta(days=n)).isoformat() for n in range(10)]


def url(student: uuid.UUID, rest: str = "") -> str:
    return f"{API}/students/{student}/mistakes{rest}"


def mistake(client: TestClient, people: People, student: uuid.UUID, **body: Any) -> Any:
    payload = {
        "category": "tajweed",
        "severity": "major",
        "description": "Ghunnah not held on noon mushaddadah",
        "noticed_on": DAYS_AGO[7],
        "surah_from": 78,
        "ayah_from": 4,
        **body,
    }
    return client.post(url(student), json=payload, headers=people.muallim)


def check(
    client: TestClient, people: People, item: dict[str, Any], result: str, day: str, **body: Any
) -> Any:
    return client.post(
        url(uuid.UUID(item["student_id"]), f"/{item['id']}/corrections"),
        json={"result": result, "checked_on": day, **body},
        headers=people.muallim,
    )


def count(session_factory: sessionmaker[Session], model: type) -> int:
    with session_factory() as db:
        return db.scalar(select(func.count()).select_from(model)) or 0


# --- record (MU-030) ------------------------------------------------------------------


def test_muallim_records_a_mistake(client: TestClient, people: People) -> None:
    response = mistake(client, people, people.child_a, subject_id=subject_id(client, people))

    assert response.status_code == 201
    body = response.json()
    assert (body["status"], body["corrected_on"], body["corrections"]) == ("open", None, [])
    assert (body["surah_from"], body["ayah_from"], body["surah_to"]) == (78, 4, 78)
    assert body["subject"]["name"] == "Hifz"


@pytest.mark.parametrize(
    "location",
    [{}, {"page_from": 582}, {"book_lesson": 12}, {"portion_text": "Lesson on madd"}],
)
def test_the_location_is_optional_and_any_kind(
    client: TestClient, people: People, location: dict[str, Any]
) -> None:
    body = {"surah_from": None, "ayah_from": None, **location}
    assert mistake(client, people, people.child_a, **body).status_code == 201


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"ayah_from": 41}, "ayah_from"),  # An-Naba has 40
        ({"surah_from": None, "ayah_from": 3}, "ayah_from"),
        ({"noticed_on": (TODAY + timedelta(days=3)).isoformat()}, "noticed_on"),
        ({"description": "   "}, "description"),
    ],
)
def test_bad_mistakes_are_refused(
    client: TestClient, people: People, body: dict[str, Any], field: str
) -> None:
    response = mistake(client, people, people.child_a, **body)
    assert response.status_code == 422
    assert field in {d["field"].split(".")[-1] for d in response.json()["error"]["details"]}


def test_a_linked_lesson_must_be_this_students(client: TestClient, people: People) -> None:
    mine = record_lesson(client, people, people.child_a).json()
    theirs = record_lesson(client, people, people.child_b).json()

    assert mistake(client, people, people.child_a, progress_entry_id=mine["id"]).status_code == 201
    other = mistake(client, people, people.child_a, progress_entry_id=theirs["id"])
    assert other.status_code == 422
    assert other.json()["error"]["details"] == [
        {"field": "progress_entry_id", "issue": "Choose a lesson of this student."}
    ]
    client.post(
        f"{API}/students/{people.child_a}/progress/{mine['id']}/void",
        json={"reason": "dup"},
        headers=people.muallim,
    )
    voided = mistake(client, people, people.child_a, progress_entry_id=mine["id"])
    assert voided.status_code == 422


def test_archived_students_get_no_new_mistakes(client: TestClient, people: People) -> None:
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    assert mistake(client, people, people.child_b).status_code == 422


@pytest.mark.parametrize(
    ("columns", "constraint"),
    [
        ({"status": MistakeStatus.CORRECTED}, "corrected_on_set"),  # D12
        ({"void_reason": "x"}, "void_reason_required"),
        ({"description": " "}, "description_not_blank"),
        ({"page_from": 700}, "page_range"),
        ({"ayah_from": 3}, "ayah_range"),
    ],
)
def test_the_database_refuses_bad_rows(
    session_factory: sessionmaker[Session],
    people: People,
    columns: dict[str, Any],
    constraint: str,
) -> None:
    values: dict[str, Any] = {
        "noticed_on": TODAY,
        "category": MistakeCategory.TAJWEED,
        "severity": MistakeSeverity.MINOR,
        "description": "x",
        **columns,
    }
    with session_factory() as db:
        db.add(Mistake(student_id=people.child_a, recorded_by=people.muallim_id, **values))
        with pytest.raises(IntegrityError, match=constraint):
            db.flush()


# --- correction checks (MU-031, V8) -----------------------------------------------------


def test_checks_drive_the_status_and_show_recurrence(client: TestClient, people: People) -> None:
    item = mistake(client, people, people.child_a).json()

    first = check(client, people, item, "improving", DAYS_AGO[5])
    assert first.status_code == 201, first.json()
    improving = first.json()
    assert (improving["status"], improving["corrected_on"]) == ("improving", None)
    corrected = check(client, people, item, "corrected", DAYS_AGO[3], remarks="Clear").json()
    assert (corrected["status"], corrected["corrected_on"]) == ("corrected", DAYS_AGO[3])
    recurred = check(client, people, item, "not_corrected", DAYS_AGO[1]).json()
    assert (recurred["status"], recurred["corrected_on"]) == ("open", None)
    assert [(c["checked_on"], c["result"]) for c in recurred["corrections"]] == [
        (DAYS_AGO[1], "not_corrected"),
        (DAYS_AGO[3], "corrected"),
        (DAYS_AGO[5], "improving"),
    ]


def test_a_backdated_check_does_not_override_a_later_one(
    client: TestClient, people: People
) -> None:
    item = mistake(client, people, people.child_a).json()
    check(client, people, item, "corrected", DAYS_AGO[1])

    older = check(client, people, item, "not_corrected", DAYS_AGO[4]).json()

    assert (older["status"], older["corrected_on"]) == ("corrected", DAYS_AGO[1])
    assert len(older["corrections"]) == 2


def test_check_dates_are_checked(client: TestClient, people: People) -> None:
    item = mistake(client, people, people.child_a).json()
    before = check(client, people, item, "corrected", DAYS_AGO[9])
    assert before.status_code == 422
    assert before.json()["error"]["details"][0]["field"] == "checked_on"
    future = (TODAY + timedelta(days=3)).isoformat()
    assert check(client, people, item, "corrected", future).status_code == 422
    today = client.post(
        url(people.child_a, f"/{item['id']}/corrections"),
        json={"result": "improving"},
        headers=people.muallim,
    )
    assert today.json()["corrections"][0]["checked_on"] == TODAY.isoformat()


def test_status_and_check_are_saved_together(
    client: TestClient,
    people: People,
    session_factory: sessionmaker[Session],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """V8: if setting the status fails, the check is not kept either."""
    item = mistake(client, people, people.child_a).json()

    def broken(_: object) -> tuple[MistakeStatus, None]:
        return MistakeStatus.CORRECTED, None  # violates D12 on flush

    monkeypatch.setattr(service, "status_after", broken)
    assert check(client, people, item, "corrected", DAYS_AGO[1]).status_code == 500

    assert count(session_factory, MistakeCorrection) == 0
    with session_factory() as db:
        stored = db.get(Mistake, uuid.UUID(item["id"]))
        assert stored is not None
        assert stored.status is MistakeStatus.OPEN


def test_checks_are_append_only(client: TestClient, people: People) -> None:
    item = mistake(client, people, people.child_a).json()
    checked = check(client, people, item, "corrected", DAYS_AGO[1]).json()
    check_id = checked["corrections"][0]["id"]
    path = url(people.child_a, f"/{item['id']}/corrections/{check_id}")
    assert client.patch(path, json={}, headers=people.muallim).status_code in (404, 405)
    assert client.delete(path, headers=people.muallim).status_code in (404, 405)


# --- edit, void, history ----------------------------------------------------------------


def test_edit_never_changes_the_status(client: TestClient, people: People) -> None:
    item = mistake(client, people, people.child_a).json()
    path = url(people.child_a, f"/{item['id']}")
    status = client.patch(path, json={"status": "corrected"}, headers=people.muallim)
    assert status.status_code == 422  # not an editable field
    edited = client.patch(path, json={"severity": "minor", "ayah_from": 5}, headers=people.muallim)
    assert edited.status_code == 200
    body = edited.json()
    assert (body["severity"], body["ayah_from"], body["status"]) == ("minor", 5, "open")


def test_noticed_date_cannot_move_after_a_check(client: TestClient, people: People) -> None:
    item = mistake(client, people, people.child_a).json()
    check(client, people, item, "improving", DAYS_AGO[5])
    moved = client.patch(
        url(people.child_a, f"/{item['id']}"),
        json={"noticed_on": DAYS_AGO[2]},
        headers=people.muallim,
    )
    assert moved.status_code == 422


def test_void_hides_the_mistake_and_stops_checks(client: TestClient, people: People) -> None:
    item = mistake(client, people, people.child_a).json()
    path = url(people.child_a, f"/{item['id']}")
    voided = client.post(f"{path}/void", json={"reason": "Wrong student"}, headers=people.muallim)
    assert voided.status_code == 200
    again = client.post(f"{path}/void", json={"reason": "again"}, headers=people.muallim)
    assert again.status_code == 409
    assert check(client, people, item, "corrected", DAYS_AGO[1]).status_code == 422
    assert client.patch(path, json={"severity": "minor"}, headers=people.muallim).status_code == 422
    for role in ("parent", "student"):
        assert client.get(path, headers=people.as_role(role)).status_code == 404
        listed = client.get(
            url(people.child_a), params={"include_voided": True}, headers=people.as_role(role)
        )
        assert listed.json()["total"] == 0
    assert client.delete(path, headers=people.muallim).status_code == 405


def test_history_records_create_check_update_void(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    item = mistake(client, people, people.child_a).json()
    check(client, people, item, "corrected", DAYS_AGO[1])
    client.patch(
        url(people.child_a, f"/{item['id']}"), json={"severity": "minor"}, headers=people.muallim
    )
    client.post(
        url(people.child_a, f"/{item['id']}/void"), json={"reason": "x"}, headers=people.muallim
    )
    history = client.get(
        f"{API}/audit-logs",
        params={"entity_type": "mistake", "entity_id": item["id"]},
        headers=people.muallim,
    ).json()
    assert [row["action"] for row in history] == ["void", "update", "check", "create"]
    assert history[2]["changes"]["after"]["status"] == "corrected"
    assert count(session_factory, AuditLog) == 4


# --- reads (MU-035, MU-037) ------------------------------------------------------------


def test_parents_and_students_read_only_their_own(client: TestClient, people: People) -> None:
    lesson = record_lesson(client, people, people.child_a).json()
    mine = mistake(client, people, people.child_a, progress_entry_id=lesson["id"]).json()
    check(client, people, mine, "improving", DAYS_AGO[2], remarks="Better")
    theirs = mistake(client, people, people.child_b).json()

    for role in ("parent", "student"):
        headers = people.as_role(role)
        listed = client.get(url(people.child_a), headers=headers).json()
        assert [i["id"] for i in listed["items"]] == [mine["id"]]
        detail = client.get(url(people.child_a, f"/{mine['id']}"), headers=headers).json()
        assert detail["corrections"][0]["remarks"] == "Better"
        for private in ("recorded_by", "progress_entry_id", "voided_at", "void_reason"):
            assert private not in detail
        assert client.get(url(people.child_b), headers=headers).status_code == 404
        assert (
            client.get(url(people.child_a, f"/{theirs['id']}"), headers=headers).status_code == 404
        )
    assert client.get(url(people.child_a), headers=people.other_parent).status_code == 404


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_writes(client: TestClient, people: People, role: str) -> None:
    item = mistake(client, people, people.child_a).json()
    headers = people.as_role(role)
    body = {"category": "other", "severity": "minor", "description": "x"}
    assert client.post(url(people.child_a), json=body, headers=headers).status_code == 403
    corrections = url(people.child_a, f"/{item['id']}/corrections")
    response = client.post(corrections, json={"result": "corrected"}, headers=headers)
    assert response.status_code == 403


def test_filters(client: TestClient, people: People) -> None:
    open_major = mistake(client, people, people.child_a).json()
    fixed = mistake(client, people, people.child_a, category="grammar", severity="minor").json()
    check(client, people, fixed, "corrected", DAYS_AGO[1])

    def ids(**params: Any) -> list[str]:
        body = client.get(url(people.child_a), params=params, headers=people.parent).json()
        return [item["id"] for item in body["items"]]

    assert ids(status=["open", "improving"]) == [open_major["id"]]
    assert ids(status="corrected") == [fixed["id"]]
    assert ids(category="grammar") == [fixed["id"]]
    assert ids(severity="major") == [open_major["id"]]
