"""MU-053 (MU-020, MU-022, MU-024, MU-026, MU-027): lesson progress entries."""

import uuid
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.models import LessonOutcome, LessonType, ProgressEntry
from tests.integration.conftest import People

API = "/api/v1"
TODAY = date.today()


def subject_id(client: TestClient, people: People, name: str = "Hifz") -> str:
    subjects = client.get(f"{API}/subjects", headers=people.muallim).json()
    found: str = next(s["id"] for s in subjects if s["name"] == name)
    return found


def url(student: uuid.UUID, rest: str = "") -> str:
    return f"{API}/students/{student}/progress{rest}"


def record(client: TestClient, people: People, student: uuid.UUID, **body: Any) -> Any:
    payload = {
        "entry_date": TODAY.isoformat(),
        "lesson_type": "sabaq",
        "outcome": "completed",
        "surah_from": 2,
        "ayah_from": 1,
        "ayah_to": 5,
        "quality_rating": 4,
        "remarks": "Good tajweed. ما شاء الله",
        **body,
    }
    if "subject_id" not in payload:
        payload["subject_id"] = subject_id(client, people)
    return client.post(url(student), json=payload, headers=people.muallim)


# --- record (MU-020) ------------------------------------------------------------------


def test_muallim_records_a_sabaq(client: TestClient, people: People) -> None:
    response = record(client, people, people.child_a)

    assert response.status_code == 201
    body = response.json()
    assert body["subject"]["name"] == "Hifz"
    assert (body["surah_from"], body["ayah_from"], body["surah_to"], body["ayah_to"]) == (
        2,
        1,
        2,
        5,
    )  # the end surah defaults to the start
    assert body["remarks"] == "Good tajweed. ما شاء الله"
    assert body["voided_at"] is None
    listed = client.get(url(people.child_a), headers=people.muallim).json()
    assert [item["id"] for item in listed["items"]] == [body["id"]]


@pytest.mark.parametrize(
    "portion",
    [
        {"page_from": 21, "page_to": 22},
        {"book_lesson": 7},
        {"portion_text": "Dua before eating"},
        {"surah_from": 1},  # the whole of Al-Fatiha
        {"surah_from": 78, "ayah_from": 1, "surah_to": 79, "ayah_to": 10},
    ],
)
def test_every_kind_of_portion_is_accepted(
    client: TestClient, people: People, portion: dict[str, Any]
) -> None:
    body = {
        "surah_from": None,
        "ayah_from": None,
        "ayah_to": None,
        **portion,
    }
    assert record(client, people, people.child_a, **body).status_code == 201


@pytest.mark.parametrize(
    ("portion", "field"),
    [
        ({}, "portion"),  # D11 at the API
        ({"surah_from": 1, "ayah_from": 1, "ayah_to": 8}, "ayah_to"),  # Al-Fatiha has 7
        ({"surah_from": 2, "ayah_from": 10, "ayah_to": 5}, "ayah_to"),
        ({"surah_from": 3, "surah_to": 2}, "surah_to"),
        ({"ayah_from": 3}, "ayah_from"),
        ({"surah_from": 2, "ayah_to": 5}, "ayah_from"),
        ({"page_from": 10, "page_to": 9}, "page_to"),
        ({"page_to": 9}, "page_from"),
    ],
)
def test_v4_portion_rules(
    client: TestClient, people: People, portion: dict[str, Any], field: str
) -> None:
    body = {"surah_from": None, "ayah_from": None, "ayah_to": None, **portion}
    response = record(client, people, people.child_a, **body)
    assert response.status_code == 422
    assert field in [d["field"] for d in response.json()["error"]["details"]]


@pytest.mark.parametrize(
    "bad",
    [
        {"quality_rating": 0},
        {"quality_rating": 6},
        {"page_from": 605},
        {"surah_from": 115},
        {"lesson_type": "reading"},
        {"remarks": "x" * 2001},
        {"recorded_by": str(uuid.uuid4())},  # not client-settable
    ],
)
def test_schema_validation(client: TestClient, people: People, bad: dict[str, Any]) -> None:
    assert record(client, people, people.child_a, **bad).status_code == 422


def test_subject_date_and_student_rules(client: TestClient, people: People) -> None:
    assert record(client, people, people.child_a, subject_id=str(uuid.uuid4())).status_code == 422
    future = (TODAY + timedelta(days=3)).isoformat()
    assert record(client, people, people.child_a, entry_date=future).status_code == 422
    hifz = subject_id(client, people)
    client.patch(f"{API}/subjects/{hifz}", json={"is_active": False}, headers=people.muallim)
    assert record(client, people, people.child_a, subject_id=hifz).status_code == 422
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    other = subject_id(client, people, "Nazra")
    assert record(client, people, people.child_b, subject_id=other).status_code == 422


def test_unknown_student_is_404(client: TestClient, people: People) -> None:
    assert record(client, people, uuid.uuid4()).status_code == 404


# --- database CHECKs (D7, D10, D11) ----------------------------------------------------


@pytest.mark.parametrize(
    ("columns", "constraint"),
    [
        ({"quality_rating": 6, "book_lesson": 1}, "rating_range"),  # D7
        ({"voided_at": "2026-03-01T00:00:00Z", "book_lesson": 1}, "void_reason_required"),  # D10
        ({}, "portion_present"),  # D11
        ({"page_from": 10, "page_to": 9}, "page_range"),
        ({"ayah_from": 3, "book_lesson": 1}, "ayah_range"),
    ],
)
def test_database_checks(
    people: People,
    session_factory: sessionmaker[Session],
    columns: dict[str, Any],
    constraint: str,
) -> None:
    """The database refuses bad rows even if a bug lets them past the service."""
    with session_factory() as db:
        subject = db.execute(text("SELECT id FROM subjects LIMIT 1")).scalar_one()
        entry = ProgressEntry(
            student_id=people.child_a,
            subject_id=subject,
            entry_date=TODAY,
            lesson_type=LessonType.SABAQ,
            outcome=LessonOutcome.COMPLETED,
            recorded_by=people.muallim_id,
            **columns,
        )
        db.add(entry)
        with pytest.raises(IntegrityError, match=constraint):
            db.flush()


# --- scoped reads (PC1-PC3, S1, S2, V5) ---------------------------------------------------


def test_parent_and_student_read_only_their_child(client: TestClient, people: People) -> None:
    mine = record(client, people, people.child_a).json()
    theirs = record(client, people, people.child_b).json()

    for role in ("parent", "student"):
        headers = people.as_role(role)
        listed = client.get(url(people.child_a), headers=headers)
        assert listed.status_code == 200  # PC1 / S1
        assert [item["id"] for item in listed.json()["items"]] == [mine["id"]]
        assert client.get(url(people.child_b), headers=headers).status_code == 404  # PC2 / S2
        # PC3: child_b's entry through child_a's URL.
        assert (
            client.get(url(people.child_a, f"/{theirs['id']}"), headers=headers).status_code == 404
        )
    assert (
        client.get(url(people.child_a, f"/{theirs['id']}"), headers=people.muallim).status_code
        == 404
    )  # PC3 holds for the Muallim too


def test_pc7_s5_parents_and_students_get_no_private_fields(
    client: TestClient, people: People
) -> None:
    entry = record(client, people, people.child_a).json()
    for role in ("parent", "student"):
        body = client.get(url(people.child_a, f"/{entry['id']}"), headers=people.as_role(role))
        assert not {"recorded_by", "voided_at", "void_reason"} & set(body.json())


@pytest.mark.parametrize("limit", [0, 101])
def test_v5_limit_bounds(client: TestClient, people: People, limit: int) -> None:
    response = client.get(url(people.child_a), params={"limit": limit}, headers=people.muallim)
    assert response.status_code == 422


def test_filters_and_newest_first(client: TestClient, people: People) -> None:
    nazra = subject_id(client, people, "Nazra")
    old = record(client, people, people.child_a, entry_date="2026-01-05").json()
    new = record(client, people, people.child_a, lesson_type="manzil").json()
    other = record(client, people, people.child_a, subject_id=nazra).json()

    items = client.get(url(people.child_a), headers=people.parent).json()["items"]
    assert items[-1]["id"] == old["id"]
    by_subject = client.get(
        url(people.child_a), params={"subject_id": nazra}, headers=people.parent
    )
    assert [i["id"] for i in by_subject.json()["items"]] == [other["id"]]
    manzil = client.get(
        url(people.child_a), params={"lesson_type": "manzil"}, headers=people.parent
    )
    assert [i["id"] for i in manzil.json()["items"]] == [new["id"]]
    january = client.get(
        url(people.child_a),
        params={"from": "2026-01-01", "to": "2026-01-31"},
        headers=people.parent,
    )
    assert [i["id"] for i in january.json()["items"]] == [old["id"]]


# --- edit and void (MU-022) ----------------------------------------------------------------


def test_edit_is_audited_with_before_and_after(client: TestClient, people: People) -> None:
    entry = record(client, people, people.child_a).json()

    edited = client.patch(
        url(people.child_a, f"/{entry['id']}"),
        json={"ayah_to": 7, "quality_rating": 5},
        headers=people.muallim,
    )

    assert edited.status_code == 200
    assert (edited.json()["ayah_to"], edited.json()["quality_rating"]) == (7, 5)
    history = client.get(
        f"{API}/audit-logs",
        params={"entity_type": "progress_entry", "entity_id": entry["id"]},
        headers=people.muallim,
    ).json()
    assert [row["action"] for row in history] == ["update", "create"]
    assert history[0]["changes"] == {
        "before": {"ayah_to": 5, "quality_rating": 4},
        "after": {"ayah_to": 7, "quality_rating": 5},
    }
    # Edits are checked like new entries (V4), and nothing is saved.
    bad = client.patch(
        url(people.child_a, f"/{entry['id']}"), json={"ayah_to": 300}, headers=people.muallim
    )
    assert bad.status_code == 422
    unchanged = client.get(url(people.child_a, f"/{entry['id']}"), headers=people.muallim).json()
    assert unchanged["ayah_to"] == 7


def test_changing_the_start_surah_resets_the_end(client: TestClient, people: People) -> None:
    entry = record(client, people, people.child_a).json()
    edited = client.patch(
        url(people.child_a, f"/{entry['id']}"),
        json={"surah_from": 1, "ayah_from": 1, "ayah_to": 7},
        headers=people.muallim,
    ).json()
    assert (edited["surah_from"], edited["surah_to"]) == (1, 1)


def test_void_hides_the_entry_from_parents_and_students(client: TestClient, people: People) -> None:
    entry = record(client, people, people.child_a).json()
    path = url(people.child_a, f"/{entry['id']}")

    assert (
        client.post(f"{path}/void", json={"reason": ""}, headers=people.muallim).status_code == 422
    )
    voided = client.post(f"{path}/void", json={"reason": "Wrong student"}, headers=people.muallim)

    assert voided.status_code == 200
    assert voided.json()["void_reason"] == "Wrong student"
    for role in ("parent", "student"):
        headers = people.as_role(role)
        assert client.get(path, headers=headers).status_code == 404
        assert client.get(url(people.child_a), headers=headers).json()["total"] == 0
        # Asking for voided entries changes nothing for them.
        hidden = client.get(url(people.child_a), params={"include_voided": True}, headers=headers)
        assert hidden.json()["total"] == 0
    assert client.get(url(people.child_a), headers=people.muallim).json()["total"] == 0
    shown = client.get(url(people.child_a), params={"include_voided": True}, headers=people.muallim)
    assert shown.json()["items"][0]["voided_at"] is not None
    assert client.get(path, headers=people.muallim).status_code == 200
    # Voided entries are final: no second void, no edits.
    assert (
        client.post(f"{path}/void", json={"reason": "x"}, headers=people.muallim).status_code == 409
    )
    assert client.patch(path, json={"remarks": "x"}, headers=people.muallim).status_code == 422
    history = client.get(
        f"{API}/audit-logs", params={"entity_id": entry["id"]}, headers=people.muallim
    ).json()
    assert history[0]["action"] == "void"
    assert history[0]["actor_name"] == "Test Person"


def test_there_is_no_delete(client: TestClient, people: People) -> None:
    entry = record(client, people, people.child_a).json()
    response = client.delete(url(people.child_a, f"/{entry['id']}"), headers=people.muallim)
    assert response.status_code == 405


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_reads_the_audit_trail(
    client: TestClient, people: People, role: str
) -> None:
    assert client.get(f"{API}/audit-logs", headers=people.as_role(role)).status_code == 403


# --- summary (MU-026) -----------------------------------------------------------------------


def test_summary_per_subject(client: TestClient, people: People) -> None:
    nazra = subject_id(client, people, "Nazra")
    record(
        client,
        people,
        people.child_a,
        quality_rating=3,
        entry_date=(TODAY - timedelta(days=2)).isoformat(),
    )
    latest = record(
        client, people, people.child_a, quality_rating=4, ayah_from=6, ayah_to=10
    ).json()
    record(
        client,
        people,
        people.child_a,
        quality_rating=1,
        entry_date=(TODAY - timedelta(days=40)).isoformat(),
    )
    voided = record(client, people, people.child_a, quality_rating=5).json()
    client.post(
        url(people.child_a, f"/{voided['id']}/void"), json={"reason": "dup"}, headers=people.muallim
    )
    record(
        client,
        people,
        people.child_a,
        subject_id=nazra,
        quality_rating=None,
        book_lesson=3,
        surah_from=None,
        ayah_from=None,
        ayah_to=None,
    )

    response = client.get(url(people.child_a, "/summary"), headers=people.student)
    assert response.status_code == 200, response.text
    summary = response.json()

    assert [item["subject"]["name"] for item in summary] == ["Nazra", "Hifz"]  # teaching order
    hifz = summary[1]
    assert hifz["latest"]["id"] == latest["id"]
    assert not {"recorded_by", "voided_at"} & set(hifz["latest"])
    assert hifz["entries_last_30_days"] == 2  # the 40-day-old and the voided one don't count
    assert hifz["average_rating_last_30_days"] == 3.5
    assert summary[0]["average_rating_last_30_days"] is None
    assert client.get(url(people.child_b, "/summary"), headers=people.student).status_code == 404
