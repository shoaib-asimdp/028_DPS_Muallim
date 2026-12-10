"""MU-054 (MU-021, MU-023, MU-025): class attendance, a student's month, bulk lessons."""

import uuid
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.models import AttendanceRecord, AttendanceStatus, AuditLog, ProgressEntry
from app.services.attendance import month_bounds, summarise
from tests.integration.conftest import People
from tests.integration.test_progress import subject_id

API = "/api/v1"
TODAY = date.today()
DAY = (TODAY - timedelta(days=1)).isoformat()


def mark(client: TestClient, people: People, records: list[dict[str, Any]], day: str = DAY) -> Any:
    return client.put(
        f"{API}/attendance", params={"date": day}, json={"records": records}, headers=people.muallim
    )


def statuses(body: dict[str, Any]) -> dict[str, str | None]:
    return {row["full_name"]: row["status"] for row in body["students"]}


def count(session_factory: sessionmaker[Session], model: type) -> int:
    with session_factory() as db:
        return db.scalar(select(func.count()).select_from(model)) or 0


# --- class attendance (MU-023) ---------------------------------------------------------


def test_the_class_starts_unmarked(client: TestClient, people: People) -> None:
    response = client.get(f"{API}/attendance", params={"date": DAY}, headers=people.muallim)

    assert response.status_code == 200
    assert statuses(response.json()) == {"Aisha Khan": None, "Bilal Ahmed": None}


def test_muallim_marks_the_class(client: TestClient, people: People) -> None:
    response = mark(
        client,
        people,
        [
            {"student_id": str(people.child_a), "status": "present"},
            {"student_id": str(people.child_b), "status": "late", "remarks": "Bus was late"},
        ],
    )

    assert response.status_code == 200
    assert statuses(response.json()) == {"Aisha Khan": "present", "Bilal Ahmed": "late"}
    bilal = next(r for r in response.json()["students"] if r["full_name"] == "Bilal Ahmed")
    assert bilal["remarks"] == "Bus was late"


def test_marking_again_updates_in_place_and_is_idempotent(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    first = [{"student_id": str(people.child_a), "status": "present"}]
    mark(client, people, first)
    audits = count(session_factory, AuditLog)
    assert mark(client, people, first).status_code == 200
    assert count(session_factory, AuditLog) == audits  # nothing changed, nothing audited

    changed = mark(client, people, [{"student_id": str(people.child_a), "status": "absent"}])

    assert statuses(changed.json())["Aisha Khan"] == "absent"
    assert count(session_factory, AttendanceRecord) == 1
    with session_factory() as db:
        last = db.scalars(select(AuditLog).order_by(AuditLog.id.desc())).first()
    assert last is not None
    assert (last.action, last.entity_type) == ("update", "attendance_record")
    assert last.changes == {"before": {"status": "present"}, "after": {"status": "absent"}}


@pytest.mark.parametrize(
    ("bad", "issue"),
    [
        ({"student_id": str(uuid.uuid4()), "status": "present"}, "Student not found."),
        ("repeat", "This student is listed more than once."),
    ],
)
def test_one_bad_row_saves_nothing(
    client: TestClient,
    people: People,
    session_factory: sessionmaker[Session],
    bad: Any,
    issue: str,
) -> None:
    """V9: all-or-nothing, and the error names the row."""
    good = {"student_id": str(people.child_a), "status": "present"}
    row = {"student_id": str(people.child_a), "status": "absent"} if bad == "repeat" else bad

    response = mark(client, people, [good, row])

    assert response.status_code == 422
    assert {"field": "records.1.student_id", "issue": issue} in response.json()["error"]["details"]
    assert count(session_factory, AttendanceRecord) == 0


def test_archived_students_and_future_days_are_refused(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    archived = mark(client, people, [{"student_id": str(people.child_b), "status": "present"}])
    assert archived.status_code == 422
    assert archived.json()["error"]["details"][0]["issue"] == "Bilal Ahmed is archived."
    future = (TODAY + timedelta(days=3)).isoformat()
    later = mark(client, people, [{"student_id": str(people.child_a), "status": "present"}], future)
    assert later.status_code == 422
    assert count(session_factory, AttendanceRecord) == 0
    # archived students drop off the class list
    listed = client.get(f"{API}/attendance", params={"date": DAY}, headers=people.muallim)
    assert statuses(listed.json()) == {"Aisha Khan": None}


def test_archived_student_already_marked_stays_on_that_day(
    client: TestClient, people: People
) -> None:
    mark(client, people, [{"student_id": str(people.child_b), "status": "present"}])
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    listed = client.get(f"{API}/attendance", params={"date": DAY}, headers=people.muallim)
    assert statuses(listed.json())["Bilal Ahmed"] == "present"


def test_bad_status_and_long_remarks_are_validation_errors(
    client: TestClient, people: People
) -> None:
    assert (
        mark(client, people, [{"student_id": str(people.child_a), "status": "gone"}]).status_code
        == 422
    )
    long = {"student_id": str(people.child_a), "status": "present", "remarks": "x" * 301}
    assert mark(client, people, [long]).status_code == 422
    assert mark(client, people, []).status_code == 422


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_sees_and_marks_the_class(
    client: TestClient, people: People, role: str
) -> None:
    headers = people.as_role(role)
    assert client.get(f"{API}/attendance", params={"date": DAY}, headers=headers).status_code == 403
    response = client.put(
        f"{API}/attendance",
        params={"date": DAY},
        json={"records": [{"student_id": str(people.child_a), "status": "present"}]},
        headers=headers,
    )
    assert response.status_code == 403


def test_two_records_for_one_day_are_refused_by_the_database(
    session_factory: sessionmaker[Session], people: People
) -> None:
    """D9: one session per student per day, even if a bug skips the service."""
    with session_factory() as db:
        for status in (AttendanceStatus.PRESENT, AttendanceStatus.ABSENT):
            db.add(
                AttendanceRecord(
                    student_id=people.child_a,
                    attendance_date=TODAY,
                    status=status,
                    recorded_by=people.muallim_id,
                )
            )
        with pytest.raises(
            IntegrityError, match="uq_attendance_records_student_id_attendance_date"
        ):
            db.flush()


# --- a student's attendance (MU-025) --------------------------------------------------


def test_parent_and_student_see_the_month_with_counts(client: TestClient, people: People) -> None:
    first, _ = month_bounds(TODAY)
    days = [first + timedelta(days=i) for i in range(4) if first + timedelta(days=i) <= TODAY]
    for day, status in zip(days, ["present", "late", "absent", "excused"], strict=False):
        mark(
            client, people, [{"student_id": str(people.child_a), "status": status}], day.isoformat()
        )

    for role in ("muallim", "parent", "student"):
        response = client.get(
            f"{API}/students/{people.child_a}/attendance", headers=people.as_role(role)
        )
        assert response.status_code == 200
        body = response.json()
        assert body["date_from"] == first.isoformat()
        assert [d["date"] for d in body["days"]] == [d.isoformat() for d in days]
        assert body["summary"]["marked"] == len(days)


def test_a_range_can_be_chosen(client: TestClient, people: People) -> None:
    mark(client, people, [{"student_id": str(people.child_a), "status": "present"}], "2026-03-02")
    mark(client, people, [{"student_id": str(people.child_a), "status": "absent"}], "2026-04-01")

    body = client.get(
        f"{API}/students/{people.child_a}/attendance",
        params={"from": "2026-03-01", "to": "2026-03-31"},
        headers=people.parent,
    ).json()

    assert body["days"] == [{"date": "2026-03-02", "status": "present", "remarks": None}]
    assert body["summary"] == {
        "present": 1,
        "absent": 0,
        "late": 0,
        "excused": 0,
        "marked": 1,
        "rate": 100,
    }
    backwards = client.get(
        f"{API}/students/{people.child_a}/attendance",
        params={"from": "2026-03-31", "to": "2026-03-01"},
        headers=people.muallim,
    )
    assert backwards.status_code == 422


@pytest.mark.parametrize("role", ["parent", "other_parent", "student"])
def test_other_children_are_404(client: TestClient, people: People, role: str) -> None:
    response = client.get(
        f"{API}/students/{people.child_b}/attendance", headers=people.as_role(role)
    )
    assert response.status_code == 404


def test_summary_rate_counts_present_and_late() -> None:
    present, late, absent, excused = AttendanceStatus
    summary = summarise([present, late, absent, excused])
    assert (summary.marked, summary.rate) == (4, 50)
    assert summarise([]).rate is None
    assert month_bounds(date(2026, 2, 14)) == (date(2026, 2, 1), date(2026, 2, 28))
    assert month_bounds(date(2026, 12, 9)) == (date(2026, 12, 1), date(2026, 12, 31))


# --- bulk lessons (MU-021) ------------------------------------------------------------


def lesson(student: uuid.UUID, hifz: str, **body: Any) -> dict[str, Any]:
    return {
        "student_id": str(student),
        "subject_id": hifz,
        "entry_date": TODAY.isoformat(),
        "lesson_type": "sabaq",
        "outcome": "completed",
        "surah_from": 78,
        "ayah_from": 1,
        "ayah_to": 10,
        **body,
    }


def test_lessons_for_several_students_are_saved_together(
    client: TestClient, people: People
) -> None:
    hifz = subject_id(client, people)
    response = client.post(
        f"{API}/progress/bulk",
        json={"entries": [lesson(people.child_a, hifz), lesson(people.child_b, hifz, ayah_to=20)]},
        headers=people.muallim,
    )

    assert response.status_code == 201
    items = response.json()["items"]
    assert [(i["student_id"], i["ayah_to"]) for i in items] == [
        (str(people.child_a), 10),
        (str(people.child_b), 20),
    ]
    listed = client.get(f"{API}/students/{people.child_b}/progress", headers=people.muallim)
    assert listed.json()["total"] == 1


def test_one_bad_lesson_saves_none_and_names_each_row(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    hifz = subject_id(client, people)
    response = client.post(
        f"{API}/progress/bulk",
        json={
            "entries": [
                lesson(people.child_a, hifz),
                lesson(people.child_b, hifz, ayah_to=41),
                lesson(uuid.uuid4(), hifz),
            ]
        },
        headers=people.muallim,
    )

    assert response.status_code == 422
    details = response.json()["error"]["details"]
    assert {"field": "entries.1.ayah_to", "issue": "Surah 78 has 40 ayahs."} in details
    assert {"field": "entries.2.student_id", "issue": "Student not found."} in details
    assert count(session_factory, ProgressEntry) == 0
    assert count(session_factory, AuditLog) == 0


def test_bulk_lessons_are_muallim_only_and_limited(client: TestClient, people: People) -> None:
    hifz = subject_id(client, people)
    body = {"entries": [lesson(people.child_a, hifz)]}
    assert client.post(f"{API}/progress/bulk", json=body, headers=people.parent).status_code == 403
    many = {"entries": [lesson(people.child_a, hifz)] * 101}
    assert client.post(f"{API}/progress/bulk", json=many, headers=people.muallim).status_code == 422


# --- lessons saved offline and sent again (MU-064) --------------------------------------


def test_sending_the_same_lessons_again_records_them_once(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    hifz = subject_id(client, people)
    ids = [str(uuid.uuid4()), str(uuid.uuid4())]
    body = {
        "entries": [
            lesson(people.child_a, hifz, id=ids[0]),
            lesson(people.child_b, hifz, id=ids[1], ayah_to=20),
        ]
    }
    first = client.post(f"{API}/progress/bulk", json=body, headers=people.muallim)
    again = client.post(f"{API}/progress/bulk", json=body, headers=people.muallim)

    assert first.status_code == again.status_code == 201
    assert [item["id"] for item in first.json()["items"]] == ids
    assert again.json() == first.json()
    assert count(session_factory, ProgressEntry) == 2
    # One "create" audit entry each, not two.
    assert count(session_factory, AuditLog) == 2


def test_a_resend_can_add_new_lessons_next_to_saved_ones(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    hifz = subject_id(client, people)
    saved = str(uuid.uuid4())
    client.post(
        f"{API}/progress/bulk",
        json={"entries": [lesson(people.child_a, hifz, id=saved)]},
        headers=people.muallim,
    )
    response = client.post(
        f"{API}/progress/bulk",
        json={"entries": [lesson(people.child_a, hifz, id=saved), lesson(people.child_b, hifz)]},
        headers=people.muallim,
    )
    assert response.status_code == 201
    assert response.json()["items"][0]["id"] == saved
    assert count(session_factory, ProgressEntry) == 2


def test_an_id_used_for_another_student_or_twice_is_refused(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    hifz = subject_id(client, people)
    taken = str(uuid.uuid4())
    client.post(
        f"{API}/progress/bulk",
        json={"entries": [lesson(people.child_a, hifz, id=taken)]},
        headers=people.muallim,
    )
    twice = str(uuid.uuid4())
    response = client.post(
        f"{API}/progress/bulk",
        json={
            "entries": [
                lesson(people.child_b, hifz, id=taken),
                lesson(people.child_a, hifz, id=twice),
                lesson(people.child_b, hifz, id=twice),
            ]
        },
        headers=people.muallim,
    )
    assert response.status_code == 422
    fields = [detail["field"] for detail in response.json()["error"]["details"]]
    assert fields == ["entries.0.id", "entries.2.id"]
    assert count(session_factory, ProgressEntry) == 1
