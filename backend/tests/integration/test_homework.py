"""MU-055 (MU-028, MU-029, MU-034, MU-036): homework."""

import uuid
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog, Homework, HomeworkStatus
from tests.integration.conftest import People
from tests.integration.test_progress import subject_id

API = "/api/v1"
TODAY = date.today()
YESTERDAY = TODAY - timedelta(days=1)


def url(student: uuid.UUID, rest: str = "") -> str:
    return f"{API}/students/{student}/homework{rest}"


def assign(client: TestClient, people: People, student: uuid.UUID, **body: Any) -> Any:
    payload = {
        "title": "Revise Surah An-Naba 1-16",
        "instructions": "Recite three times to a parent.",
        "due_on": (TODAY + timedelta(days=2)).isoformat(),
        **body,
    }
    return client.post(url(student), json=payload, headers=people.muallim)


def review(client: TestClient, people: People, item: dict[str, Any], **body: Any) -> Any:
    return client.patch(
        url(uuid.UUID(item["student_id"]), f"/{item['id']}"), json=body, headers=people.muallim
    )


def count(session_factory: sessionmaker[Session], model: type) -> int:
    with session_factory() as db:
        return db.scalar(select(func.count()).select_from(model)) or 0


# --- assign (MU-028) ------------------------------------------------------------------


def test_muallim_assigns_homework(client: TestClient, people: People) -> None:
    hifz = subject_id(client, people)
    response = assign(client, people, people.child_a, subject_id=hifz)

    assert response.status_code == 201
    body = response.json()
    assert body["assigned_on"] == TODAY.isoformat()  # defaults to today
    assert body["status"] == "assigned"
    assert body["subject"]["name"] == "Hifz"
    assert body["reviewed_on"] is None
    listed = client.get(url(people.child_a), headers=people.parent).json()
    assert [item["id"] for item in listed["items"]] == [body["id"]]


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"due_on": (TODAY - timedelta(days=5)).isoformat()}, "due_on"),  # before assigned
        (
            {
                "assigned_on": (TODAY + timedelta(days=5)).isoformat(),
                "due_on": (TODAY + timedelta(days=6)).isoformat(),
            },
            "assigned_on",
        ),
    ],
)
def test_dates_are_checked(
    client: TestClient, people: People, body: dict[str, Any], field: str
) -> None:
    response = assign(client, people, people.child_a, **body)
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == field


def test_blank_titles_inactive_subjects_and_archived_students_are_refused(
    client: TestClient, people: People
) -> None:
    assert assign(client, people, people.child_a, title="   ").status_code == 422
    hifz = subject_id(client, people)
    client.patch(f"{API}/subjects/{hifz}", json={"is_active": False}, headers=people.muallim)
    assert assign(client, people, people.child_a, subject_id=hifz).status_code == 422
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    archived = assign(client, people, people.child_b)
    assert archived.status_code == 422
    assert archived.json()["error"]["details"] == [
        {"field": "student", "issue": "Bilal Ahmed is archived."}
    ]


@pytest.mark.parametrize(
    ("columns", "constraint"),
    [
        ({"assigned_on": TODAY, "due_on": YESTERDAY}, "due_after_assigned"),  # D8
        ({"status": HomeworkStatus.COMPLETED}, "reviewed_on_set"),
        ({"quality_rating": 6}, "rating_range"),
        ({"void_reason": "x"}, "void_reason_required"),
        ({"title": "  "}, "title_not_blank"),
    ],
)
def test_the_database_refuses_bad_rows(
    session_factory: sessionmaker[Session],
    people: People,
    columns: dict[str, Any],
    constraint: str,
) -> None:
    values: dict[str, Any] = {
        "title": "Practise",
        "assigned_on": TODAY,
        "due_on": TODAY,
        **columns,
    }
    with session_factory() as db:
        db.add(Homework(student_id=people.child_a, recorded_by=people.muallim_id, **values))
        with pytest.raises(IntegrityError, match=constraint):
            db.flush()


def test_the_same_homework_for_several_students(client: TestClient, people: People) -> None:
    response = client.post(
        f"{API}/homework",
        json={
            "title": "Learn dua before sleeping",
            "due_on": TODAY.isoformat(),
            "student_ids": [str(people.child_a), str(people.child_b)],
        },
        headers=people.muallim,
    )

    assert response.status_code == 201
    assert sorted(i["student_id"] for i in response.json()["items"]) == sorted(
        [str(people.child_a), str(people.child_b)]
    )
    for child in (people.child_a, people.child_b):
        assert client.get(url(child), headers=people.muallim).json()["total"] == 1


@pytest.mark.parametrize(
    ("ids", "issue"),
    [
        (lambda p: [p.child_a, uuid.uuid4()], "Student not found."),
        (lambda p: [p.child_a, p.child_a], "This student is listed more than once."),
    ],
)
def test_one_bad_student_assigns_nothing(
    client: TestClient,
    people: People,
    session_factory: sessionmaker[Session],
    ids: Any,
    issue: str,
) -> None:
    response = client.post(
        f"{API}/homework",
        json={
            "title": "Practise",
            "due_on": TODAY.isoformat(),
            "student_ids": [str(i) for i in ids(people)],
        },
        headers=people.muallim,
    )
    assert response.status_code == 422
    assert {"field": "student_ids.1", "issue": issue} in response.json()["error"]["details"]
    assert count(session_factory, Homework) == 0
    assert count(session_factory, AuditLog) == 0


# --- review (MU-029) ------------------------------------------------------------------


def test_review_sets_status_date_rating_and_remarks(client: TestClient, people: People) -> None:
    item = assign(client, people, people.child_a).json()

    response = review(
        client, people, item, status="completed", quality_rating=4, review_remarks="Fluent"
    )

    assert response.status_code == 200
    body = response.json()
    assert (
        body["status"],
        body["reviewed_on"],
        body["quality_rating"],
        body["review_remarks"],
    ) == (
        "completed",
        TODAY.isoformat(),
        4,
        "Fluent",
    )
    history = client.get(
        f"{API}/audit-logs",
        params={"entity_type": "homework", "entity_id": item["id"]},
        headers=people.muallim,
    ).json()
    assert [row["action"] for row in history] == ["update", "create"]
    assert history[0]["changes"]["after"]["status"] == "completed"


def test_a_review_can_be_corrected_but_not_reopened(client: TestClient, people: People) -> None:
    item = assign(client, people, people.child_a).json()
    review(client, people, item, status="completed", quality_rating=5)

    corrected = review(client, people, item, status="incomplete", quality_rating=2)
    assert corrected.status_code == 200
    assert corrected.json()["status"] == "incomplete"

    reopened = review(client, people, item, status="assigned")
    assert reopened.status_code == 409
    assert reopened.json()["error"]["code"] == "CONFLICT"


def test_review_rules(client: TestClient, people: People) -> None:
    item = assign(client, people, people.child_a).json()
    # review fields without a review status
    early = review(client, people, item, quality_rating=3)
    assert early.status_code == 422
    assert early.json()["error"]["details"][0]["field"] == "quality_rating"
    # excused homework is not rated
    assert review(client, people, item, status="excused", quality_rating=3).status_code == 422
    # not before it was assigned, not in the future
    before = (TODAY - timedelta(days=3)).isoformat()
    assert review(client, people, item, status="completed", reviewed_on=before).status_code == 422
    future = (TODAY + timedelta(days=3)).isoformat()
    assert review(client, people, item, status="completed", reviewed_on=future).status_code == 422
    # excusing a rated review clears the rating
    review(client, people, item, status="completed", quality_rating=4)
    excused = review(client, people, item, status="excused")
    assert (excused.json()["status"], excused.json()["quality_rating"]) == ("excused", None)


def test_content_can_be_edited_and_dates_stay_consistent(
    client: TestClient, people: People
) -> None:
    item = assign(client, people, people.child_a).json()
    edited = review(client, people, item, title="Revise An-Naba 1-20", due_on=TODAY.isoformat())
    assert (edited.json()["title"], edited.json()["due_on"]) == (
        "Revise An-Naba 1-20",
        TODAY.isoformat(),
    )
    backwards = review(client, people, item, due_on=(TODAY - timedelta(days=3)).isoformat())
    assert backwards.status_code == 422
    assert review(client, people, item, title=None).status_code == 422


def test_void_hides_homework_and_stops_changes(client: TestClient, people: People) -> None:
    item = assign(client, people, people.child_a).json()
    path = url(people.child_a, f"/{item['id']}")

    assert (
        client.post(f"{path}/void", json={"reason": ""}, headers=people.muallim).status_code == 422
    )
    voided = client.post(f"{path}/void", json={"reason": "Wrong student"}, headers=people.muallim)
    assert voided.status_code == 200
    assert voided.json()["void_reason"] == "Wrong student"
    again = client.post(f"{path}/void", json={"reason": "again"}, headers=people.muallim)
    assert again.status_code == 409
    assert review(client, people, item, status="completed").status_code == 422
    for role in ("parent", "student"):
        assert client.get(path, headers=people.as_role(role)).status_code == 404
        listed = client.get(
            url(people.child_a), params={"include_voided": True}, headers=people.as_role(role)
        )
        assert listed.json()["total"] == 0
    with_voided = client.get(
        url(people.child_a), params={"include_voided": True}, headers=people.muallim
    )
    assert with_voided.json()["total"] == 1
    assert client.delete(path, headers=people.muallim).status_code == 405


# --- reads (MU-034, MU-036; PC1-PC3, S1, S2, S5) ----------------------------------------


def test_parents_and_students_read_only_their_own(client: TestClient, people: People) -> None:
    mine = assign(client, people, people.child_a).json()
    theirs = assign(client, people, people.child_b).json()

    for role in ("parent", "student"):
        headers = people.as_role(role)
        body = client.get(url(people.child_a), headers=headers).json()
        assert [i["id"] for i in body["items"]] == [mine["id"]]
        assert "recorded_by" not in body["items"][0]
        assert "voided_at" not in body["items"][0]
        assert client.get(url(people.child_b), headers=headers).status_code == 404
        # PC3: another child's homework through this child's URL
        assert (
            client.get(url(people.child_a, f"/{theirs['id']}"), headers=headers).status_code == 404
        )
    other = client.get(url(people.child_a), headers=people.other_parent)
    assert other.status_code == 404


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_writes(client: TestClient, people: People, role: str) -> None:
    item = assign(client, people, people.child_a).json()
    headers = people.as_role(role)
    body = {"title": "x", "due_on": TODAY.isoformat()}
    assert client.post(url(people.child_a), json=body, headers=headers).status_code == 403
    path = url(people.child_a, f"/{item['id']}")
    assert client.patch(path, json={"status": "completed"}, headers=headers).status_code == 403
    assert client.get(f"{API}/homework/due", headers=headers).status_code == 403


def test_status_filter(client: TestClient, people: People) -> None:
    done = assign(client, people, people.child_a, title="Done").json()
    review(client, people, done, status="completed")
    assign(client, people, people.child_a, title="Open")

    def titles(*statuses: str) -> list[str]:
        query = "&".join(f"status={s}" for s in statuses)
        body = client.get(f"{url(people.child_a)}?{query}", headers=people.parent).json()
        return [item["title"] for item in body["items"]]

    assert titles("assigned") == ["Open"]
    assert titles("completed", "incomplete", "excused") == ["Done"]
    assert (
        client.get(f"{url(people.child_a)}?status=bogus", headers=people.parent).status_code == 422
    )


# --- due list -------------------------------------------------------------------------


def test_due_list_shows_unreviewed_homework_due_by_a_day(
    client: TestClient, people: People
) -> None:
    week_ago = (TODAY - timedelta(days=7)).isoformat()
    overdue = assign(
        client,
        people,
        people.child_b,
        title="Overdue",
        assigned_on=week_ago,
        due_on=YESTERDAY.isoformat(),
    ).json()
    today = assign(
        client,
        people,
        people.child_a,
        title="Today",
        assigned_on=week_ago,
        due_on=TODAY.isoformat(),
    ).json()
    assign(client, people, people.child_a, title="Later")
    reviewed = assign(
        client,
        people,
        people.child_a,
        title="Reviewed",
        assigned_on=week_ago,
        due_on=YESTERDAY.isoformat(),
    ).json()
    review(client, people, reviewed, status="completed")
    voided = assign(
        client,
        people,
        people.child_a,
        title="Voided",
        assigned_on=week_ago,
        due_on=YESTERDAY.isoformat(),
    ).json()
    client.post(
        url(people.child_a, f"/{voided['id']}/void"), json={"reason": "dup"}, headers=people.muallim
    )

    due = client.get(f"{API}/homework/due", headers=people.muallim).json()
    assert [(i["title"], i["student_name"]) for i in due] == [
        ("Overdue", "Bilal Ahmed"),
        ("Today", "Aisha Khan"),
    ]
    assert due[0]["id"] == overdue["id"]
    only_overdue = client.get(
        f"{API}/homework/due", params={"overdue": True}, headers=people.muallim
    ).json()
    assert [i["id"] for i in only_overdue] == [overdue["id"]]
    earlier = client.get(
        f"{API}/homework/due", params={"on": week_ago}, headers=people.muallim
    ).json()
    assert earlier == []
    assert today["status"] == "assigned"


def test_due_list_leaves_out_archived_students(client: TestClient, people: People) -> None:
    assign(client, people, people.child_b, due_on=TODAY.isoformat())
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    assert client.get(f"{API}/homework/due", headers=people.muallim).json() == []


def test_open_homework_index_exists(session_factory: sessionmaker[Session]) -> None:
    with session_factory() as db:
        definition = db.execute(
            text("SELECT indexdef FROM pg_indexes WHERE indexname = 'ix_homework_open_due'")
        ).scalar_one()
    assert "WHERE ((status = 'assigned'::homework_status) AND (voided_at IS NULL))" in definition
