"""MU-057 (MU-032, MU-033, MU-038): revision schedule, results and rescheduling."""

import uuid
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog, RevisionItem, RevisionStatus
from app.services import revision as service
from tests.integration.conftest import People
from tests.integration.test_progress import subject_id

API = "/api/v1"
TODAY = service.today()


def day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


def url(student: uuid.UUID, rest: str = "") -> str:
    return f"{API}/students/{student}/revisions{rest}"


def schedule(client: TestClient, people: People, student: uuid.UUID, *items: dict[str, Any]) -> Any:
    return client.post(url(student), json={"items": list(items)}, headers=people.muallim)


def one(client: TestClient, people: People, student: uuid.UUID, **item: Any) -> dict[str, Any]:
    body = {"scheduled_for": day(0), "page_from": 1, "page_to": 4, **item}
    response = schedule(client, people, student, body)
    assert response.status_code == 201, response.json()
    result: dict[str, Any] = response.json()["items"][0]
    return result


def patch(client: TestClient, people: People, item: dict[str, Any], **body: Any) -> Any:
    return client.patch(
        url(uuid.UUID(item["student_id"]), f"/{item['id']}"), json=body, headers=people.muallim
    )


def reschedule(client: TestClient, people: People, item: dict[str, Any], **body: Any) -> Any:
    return client.post(
        url(uuid.UUID(item["student_id"]), f"/{item['id']}/reschedule"),
        json=body,
        headers=people.muallim,
    )


def count(session_factory: sessionmaker[Session], model: type) -> int:
    with session_factory() as db:
        return db.scalar(select(func.count()).select_from(model)) or 0


# --- schedule (MU-032) -------------------------------------------------------------------


def test_muallim_schedules_a_week_of_revision(client: TestClient, people: People) -> None:
    hifz = subject_id(client, people)
    items = [
        {"scheduled_for": day(n), "page_from": 1 + 4 * n, "page_to": 4 + 4 * n, "subject_id": hifz}
        for n in range(7)
    ]
    response = schedule(client, people, people.child_a, *items)

    assert response.status_code == 201
    created = response.json()["items"]
    assert [(i["scheduled_for"], i["page_from"]) for i in created] == [
        (day(n), 1 + 4 * n) for n in range(7)
    ]
    assert {i["status"] for i in created} == {"pending"}
    assert created[0]["subject"]["name"] == "Hifz"
    assert created[0]["rescheduled_from"] is None


def test_one_bad_item_schedules_nothing(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    response = schedule(
        client,
        people,
        people.child_a,
        {"scheduled_for": day(0), "page_from": 1},
        {"scheduled_for": day(1)},
        {"scheduled_for": day(400), "surah_from": 78, "ayah_from": 41},
    )

    assert response.status_code == 422
    fields = {d["field"] for d in response.json()["error"]["details"]}
    assert fields == {"items.1.portion", "items.2.scheduled_for", "items.2.ayah_from"}
    assert count(session_factory, RevisionItem) == 0
    assert count(session_factory, AuditLog) == 0


def test_batch_size_is_limited(client: TestClient, people: People) -> None:
    item = {"scheduled_for": day(0), "page_from": 1}
    assert schedule(client, people, people.child_a).status_code == 422
    assert schedule(client, people, people.child_a, *[item] * 32).status_code == 422


def test_archived_students_get_no_new_revision(client: TestClient, people: People) -> None:
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    response = schedule(client, people, people.child_b, {"scheduled_for": day(0), "page_from": 1})
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "student"


@pytest.mark.parametrize(
    ("columns", "constraint"),
    [
        ({"status": RevisionStatus.DONE}, "completed_on_matches_status"),  # D14
        ({"completed_on": TODAY}, "completed_on_matches_status"),  # D14
        ({"quality_rating": 4}, "rating_only_when_done"),
        ({"page_from": None}, "portion_present"),
        ({"page_from": 700}, "page_range"),
    ],
)
def test_the_database_refuses_bad_rows(
    session_factory: sessionmaker[Session],
    people: People,
    columns: dict[str, Any],
    constraint: str,
) -> None:
    values: dict[str, Any] = {"scheduled_for": TODAY, "page_from": 3, **columns}
    with session_factory() as db:
        db.add(RevisionItem(student_id=people.child_a, recorded_by=people.muallim_id, **values))
        with pytest.raises(IntegrityError, match=constraint):
            db.flush()


def test_an_item_is_rescheduled_only_once_in_the_database(
    session_factory: sessionmaker[Session], people: People
) -> None:
    with session_factory() as db:
        first = RevisionItem(
            student_id=people.child_a,
            recorded_by=people.muallim_id,
            scheduled_for=TODAY,
            page_from=1,
            status=RevisionStatus.MISSED,
        )
        db.add(first)
        db.flush()
        for offset in (1, 2):
            db.add(
                RevisionItem(
                    student_id=people.child_a,
                    recorded_by=people.muallim_id,
                    scheduled_for=TODAY + timedelta(days=offset),
                    page_from=1,
                    rescheduled_from_id=first.id,
                )
            )
        with pytest.raises(IntegrityError, match="uq_revision_items_rescheduled_from_id"):
            db.flush()


# --- results (MU-033) ----------------------------------------------------------------------


def test_marking_done_records_the_day_rating_and_remarks(
    client: TestClient, people: People
) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(-1))
    response = patch(client, people, item, status="done", quality_rating=4, remarks="Fluent")

    assert response.status_code == 200
    body = response.json()
    assert (body["status"], body["completed_on"], body["quality_rating"], body["remarks"]) == (
        "done",
        TODAY.isoformat(),
        4,
        "Fluent",
    )


def test_result_rules(client: TestClient, people: People) -> None:
    upcoming = one(client, people, people.child_a, scheduled_for=day(5))
    assert patch(client, people, upcoming, status="missed").status_code == 422
    assert patch(client, people, upcoming, quality_rating=3).status_code == 422
    assert patch(client, people, upcoming, status="cancelled", quality_rating=3).status_code == 422
    future = patch(client, people, upcoming, status="done", completed_on=day(3))
    assert future.json()["error"]["details"][0]["field"] == "completed_on"
    assert patch(client, people, upcoming, status="cancelled").json()["status"] == "cancelled"


def test_a_result_never_goes_back_to_pending_but_can_be_corrected(
    client: TestClient, people: People
) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(-2))
    patch(client, people, item, status="done", quality_rating=5)

    back = patch(client, people, item, status="pending")
    assert back.status_code == 409
    corrected = patch(client, people, item, status="missed").json()
    assert (corrected["status"], corrected["completed_on"], corrected["quality_rating"]) == (
        "missed",
        None,
        None,
    )


def test_only_pending_revision_can_be_moved(client: TestClient, people: People) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(-1))
    moved = patch(client, people, item, scheduled_for=day(2), page_from=10, page_to=12).json()
    assert (moved["scheduled_for"], moved["page_from"], moved["page_to"]) == (day(2), 10, 12)
    patch(client, people, item, status="cancelled")
    assert patch(client, people, item, scheduled_for=day(3)).status_code == 422
    assert patch(client, people, item, remarks="Away").json()["remarks"] == "Away"


# --- reschedule ------------------------------------------------------------------------------


def test_rescheduling_keeps_the_missed_item_and_links_both(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    item = one(
        client,
        people,
        people.child_a,
        scheduled_for=day(-1),
        surah_from=67,
        page_from=None,
        page_to=None,
    )
    response = reschedule(client, people, item, scheduled_for=day(1), remarks="Was absent")

    assert response.status_code == 201
    later = response.json()
    assert (later["status"], later["scheduled_for"], later["surah_from"]) == (
        "pending",
        day(1),
        67,
    )
    assert later["rescheduled_from"] == {"id": item["id"], "scheduled_for": day(-1)}
    original = client.get(url(people.child_a, f"/{item['id']}"), headers=people.parent).json()
    assert (original["status"], original["remarks"]) == ("missed", "Was absent")
    assert original["rescheduled_to"] == {"id": later["id"], "scheduled_for": day(1)}
    assert count(session_factory, RevisionItem) == 2

    assert reschedule(client, people, item, scheduled_for=day(2)).status_code == 409
    assert patch(client, people, item, status="done").status_code == 409


def test_a_future_item_is_cancelled_when_moved(client: TestClient, people: People) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(3))
    assert reschedule(client, people, item, scheduled_for=day(4), mark_as="missed").status_code == (
        422
    )
    reschedule(client, people, item, scheduled_for=day(4))
    original = client.get(url(people.child_a, f"/{item['id']}"), headers=people.muallim).json()
    assert original["status"] == "cancelled"


def test_reschedule_rules(client: TestClient, people: People) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(-3))
    for new_day in (day(-3), day(-5)):
        assert reschedule(client, people, item, scheduled_for=new_day).status_code == 422
    assert reschedule(client, people, item, scheduled_for=day(-2)).status_code == 422  # past
    done = one(client, people, people.child_a, scheduled_for=day(-1))
    patch(client, people, done, status="done")
    assert reschedule(client, people, done, scheduled_for=day(1)).status_code == 409
    missed = one(client, people, people.child_a, scheduled_for=day(-1))
    patch(client, people, missed, status="missed")
    wrong = reschedule(client, people, missed, scheduled_for=day(1), mark_as="cancelled")
    assert wrong.status_code == 422
    assert reschedule(client, people, missed, scheduled_for=day(1)).status_code == 201


def test_a_failed_reschedule_changes_nothing(
    client: TestClient,
    people: People,
    session_factory: sessionmaker[Session],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(-1))

    def broken(*args: Any, **kwargs: Any) -> None:
        raise RuntimeError("audit store unavailable")

    monkeypatch.setattr(service, "_audit", broken)
    assert reschedule(client, people, item, scheduled_for=day(1)).status_code == 500
    monkeypatch.undo()
    original = client.get(url(people.child_a, f"/{item['id']}"), headers=people.muallim).json()
    assert original["status"] == "pending"
    assert count(session_factory, RevisionItem) == 1


def test_history_records_create_update_and_reschedule(client: TestClient, people: People) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(-1))
    patch(client, people, item, remarks="Weak on page 3")
    later = reschedule(client, people, item, scheduled_for=day(1)).json()

    def history(entity: str) -> list[dict[str, Any]]:
        rows: list[dict[str, Any]] = client.get(
            f"{API}/audit-logs",
            params={"entity_type": "revision", "entity_id": entity},
            headers=people.muallim,
        ).json()
        return rows

    rows = history(item["id"])
    assert [row["action"] for row in rows] == ["reschedule", "update", "create"]
    assert rows[0]["changes"]["after"] == {"status": "missed", "rescheduled_to": day(1)}
    assert history(later["id"])[0]["changes"]["after"]["rescheduled_from"] == day(-1)


# --- reads (MU-038) ------------------------------------------------------------------------


def test_parents_and_students_read_only_their_own(client: TestClient, people: People) -> None:
    mine = one(client, people, people.child_a)
    theirs = one(client, people, people.child_b)

    for role in ("parent", "student"):
        headers = people.as_role(role)
        listed = client.get(url(people.child_a), headers=headers).json()
        assert [i["id"] for i in listed["items"]] == [mine["id"]]
        assert "recorded_by" not in listed["items"][0]
        assert client.get(url(people.child_b), headers=headers).status_code == 404
        assert (
            client.get(url(people.child_a, f"/{theirs['id']}"), headers=headers).status_code == 404
        )
        assert client.get(f"{API}/revisions/due", headers=headers).status_code == 403
    assert client.get(url(people.child_a), headers=people.other_parent).status_code == 404


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_writes(client: TestClient, people: People, role: str) -> None:
    item = one(client, people, people.child_a, scheduled_for=day(-1))
    headers = people.as_role(role)
    body = {"items": [{"scheduled_for": day(0), "page_from": 1}]}
    assert client.post(url(people.child_a), json=body, headers=headers).status_code == 403
    single = url(people.child_a, f"/{item['id']}")
    assert client.patch(single, json={"status": "done"}, headers=headers).status_code == 403
    moved = client.post(f"{single}/reschedule", json={"scheduled_for": day(1)}, headers=headers)
    assert moved.status_code == 403


def test_list_filters_and_order(client: TestClient, people: People) -> None:
    old = one(client, people, people.child_a, scheduled_for=day(-3))
    patch(client, people, old, status="done")
    soon = one(client, people, people.child_a, scheduled_for=day(1))
    later = one(client, people, people.child_a, scheduled_for=day(4))

    def ids(**params: Any) -> list[str]:
        body = client.get(url(people.child_a), params=params, headers=people.student).json()
        return [item["id"] for item in body["items"]]

    assert ids() == [old["id"], soon["id"], later["id"]]
    assert ids(newest_first=True) == [later["id"], soon["id"], old["id"]]
    assert ids(status="pending") == [soon["id"], later["id"]]
    assert ids(status=["done", "missed"]) == [old["id"]]
    assert ids(**{"from": day(0), "to": day(2)}) == [soon["id"]]


def test_due_lists_pending_revision_across_students(client: TestClient, people: People) -> None:
    overdue = one(client, people, people.child_b, scheduled_for=day(-2))
    today_a = one(client, people, people.child_a)
    one(client, people, people.child_a, scheduled_for=day(1))
    done = one(client, people, people.child_a, scheduled_for=day(-1))
    patch(client, people, done, status="done")

    rows = client.get(f"{API}/revisions/due", headers=people.muallim).json()
    assert [(r["id"], r["student_name"]) for r in rows] == [
        (overdue["id"], "Bilal Ahmed"),
        (today_a["id"], "Aisha Khan"),
    ]
    late = client.get(f"{API}/revisions/due", params={"overdue": True}, headers=people.muallim)
    assert [r["id"] for r in late.json()] == [overdue["id"]]

    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    rows = client.get(f"{API}/revisions/due", headers=people.muallim).json()
    assert [r["id"] for r in rows] == [today_a["id"]]
