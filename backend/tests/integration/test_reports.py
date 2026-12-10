"""MU-060 (MU-044, MU-045): a student's report and the class report, against fixtures."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.services.reports import average, percent
from tests.integration.conftest import People
from tests.integration.test_attendance import mark as mark_attendance
from tests.integration.test_notifications import homework, mistake
from tests.integration.test_progress import record as record_lesson
from tests.integration.test_revision import one as revise

API = "/api/v1"
TODAY = datetime.now(UTC).date()
PERIOD = {"from": (TODAY - timedelta(days=20)).isoformat(), "to": TODAY.isoformat()}


def day(offset: int) -> str:
    return (TODAY + timedelta(days=offset)).isoformat()


def report(client: TestClient, headers: dict[str, str], student: uuid.UUID, **params: Any) -> Any:
    return client.get(
        f"{API}/students/{student}/report", params={**PERIOD, **params}, headers=headers
    )


def class_report(client: TestClient, headers: dict[str, str], **params: Any) -> Any:
    return client.get(f"{API}/reports/class", params={**PERIOD, **params}, headers=headers)


def review(client: TestClient, people: People, student: uuid.UUID, item: Any, status: str) -> None:
    response = client.patch(
        f"{API}/students/{student}/homework/{item['id']}",
        json={"status": status},
        headers=people.muallim,
    )
    assert response.status_code == 200, response.json()


def result(client: TestClient, people: People, student: uuid.UUID, item: Any, **body: Any) -> None:
    response = client.patch(
        f"{API}/students/{student}/revisions/{item['id']}", json=body, headers=people.muallim
    )
    assert response.status_code == 200, response.json()


def fill(client: TestClient, people: People) -> None:
    """Aisha's period: lessons, homework, mistakes, attendance and revision, plus records
    outside the period, voided ones and Bilal's, which must not count."""
    a = people.child_a
    for offset, kind, outcome, rating in (
        (-1, "sabaq", "completed", 5),
        (-2, "sabaq", "partial", 3),
        (-3, "sabqi", "completed", None),
        (-4, "manzil", "repeat", 2),
    ):
        response = record_lesson(
            client,
            people,
            a,
            entry_date=day(offset),
            lesson_type=kind,
            outcome=outcome,
            quality_rating=rating,
        )
        assert response.status_code == 201, response.json()
    record_lesson(client, people, a, entry_date=day(-30))  # before the period
    voided = record_lesson(client, people, a, entry_date=day(-1)).json()
    client.post(
        f"{API}/students/{a}/progress/{voided['id']}/void",
        json={"reason": "Twice"},
        headers=people.muallim,
    )
    record_lesson(client, people, people.child_b, entry_date=day(-1))

    for status in ("completed", "completed", "incomplete", "excused"):
        review(
            client,
            people,
            a,
            homework(client, people, a, assigned_on=day(-10), due_on=day(-5)),
            status,
        )
    homework(client, people, a, due_on=day(2))  # still assigned, due in... after the period
    homework(client, people, a, assigned_on=day(-3), due_on=day(0))  # assigned, in the period

    corrected = mistake(client, people, a, noticed_on=day(-6))
    client.post(
        f"{API}/students/{a}/mistakes/{corrected['id']}/corrections",
        json={"result": "corrected", "checked_on": day(-1)},
        headers=people.muallim,
    )
    mistake(client, people, a, noticed_on=day(-2), severity="minor")
    mistake(client, people, a, noticed_on=day(-40))  # before the period, still open
    earlier = mistake(client, people, a, noticed_on=day(-45))  # corrected before the period
    client.post(
        f"{API}/students/{a}/mistakes/{earlier['id']}/corrections",
        json={"result": "corrected", "checked_on": day(-35)},
        headers=people.muallim,
    )

    for offset, status in ((-1, "present"), (-2, "late"), (-3, "absent"), (-4, "excused")):
        mark_attendance(client, people, [{"student_id": str(a), "status": status}], day(offset))

    done = revise(client, people, a, scheduled_for=day(-3))
    result(client, people, a, done, status="done", quality_rating=4)
    missed = revise(client, people, a, scheduled_for=day(-2))
    result(client, people, a, missed, status="missed")
    moved = revise(client, people, a, scheduled_for=day(-1))
    client.post(
        f"{API}/students/{a}/revisions/{moved['id']}/reschedule",
        json={"scheduled_for": day(0)},
        headers=people.muallim,
    )


def test_percentages_have_no_zero_denominator() -> None:
    assert percent(0, 0) is None
    assert percent(2, 3) == 67
    assert average(0, 0) is None
    assert average(10, 3) == 3.3


def test_student_report_matches_fixtures(client: TestClient, people: People) -> None:
    fill(client, people)
    response = report(client, people.muallim, people.child_a)
    assert response.status_code == 200, response.json()
    body = response.json()

    lessons = body["lessons"]
    assert (lessons["total"], lessons["average_rating"]) == (4, 3.3)
    assert (lessons["completed"], lessons["partial"], lessons["repeat"]) == (2, 1, 1)
    assert [(g["lesson_type"], g["count"], g["average_rating"]) for g in lessons["by_type"]] == [
        ("sabaq", 2, 4.0),
        ("sabqi", 1, None),
        ("manzil", 1, 2.0),
    ]
    assert [(g["subject"]["name"], g["count"]) for g in lessons["by_subject"]] == [("Hifz", 4)]

    assert body["homework"] == {
        "completed": 2,
        "incomplete": 1,
        "excused": 1,
        "assigned": 1,
        "completion_rate": 67,
    }
    assert body["mistakes"] == {"noticed": 2, "noticed_major": 1, "corrected": 1, "still_open": 1}
    attendance = body["attendance"]
    assert (attendance["present"], attendance["late"], attendance["absent"]) == (1, 1, 1)
    assert (attendance["marked"], attendance["rate"]) == (4, 50)
    assert body["revision"] == {
        "done": 1,
        "missed": 1,
        "cancelled": 0,
        "pending": 1,  # the moved item's new day
        "moved": 1,
        "completion_rate": 50,
    }
    assert (body["date_from"], body["date_to"]) == (PERIOD["from"], PERIOD["to"])


def test_an_empty_period_gives_no_rates(client: TestClient, people: People) -> None:
    body = report(client, people.muallim, people.child_b, to=PERIOD["from"]).json()
    assert body["lessons"]["total"] == 0
    assert body["lessons"]["average_rating"] is None
    assert body["homework"]["completion_rate"] is None
    assert body["attendance"]["rate"] is None
    assert body["revision"]["completion_rate"] is None


def test_default_period_is_this_month(client: TestClient, people: People) -> None:
    body = client.get(f"{API}/students/{people.child_a}/report", headers=people.muallim).json()
    assert body["date_from"] == TODAY.replace(day=1).isoformat()
    assert body["date_to"] >= TODAY.isoformat()


@pytest.mark.parametrize(
    "params",
    [
        {"from": day(0), "to": day(-1)},
        {"from": day(-400), "to": day(0)},
    ],
)
def test_bad_ranges_are_rejected(
    client: TestClient, people: People, params: dict[str, str]
) -> None:
    for response in (
        report(client, people.muallim, people.child_a, **params),
        class_report(client, people.muallim, **params),
    ):
        assert response.status_code == 422
        assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_pc2_s2_parents_and_students_see_their_own(client: TestClient, people: People) -> None:
    fill(client, people)
    muallim = report(client, people.muallim, people.child_a).json()
    assert report(client, people.parent, people.child_a).json() == muallim
    assert report(client, people.student, people.child_a).json() == muallim
    assert report(client, people.parent, people.child_b).status_code == 404
    assert report(client, people.student, people.child_b).status_code == 404
    assert report(client, people.other_parent, people.child_a).status_code == 404
    assert client.get(f"{API}/students/{people.child_a}/report").status_code == 401


def test_class_report_has_a_row_per_current_student(client: TestClient, people: People) -> None:
    fill(client, people)
    response = class_report(client, people.muallim)
    assert response.status_code == 200, response.json()
    rows = response.json()["students"]
    assert [row["full_name"] for row in rows] == ["Aisha Khan", "Bilal Ahmed"]
    aisha, bilal = rows
    assert {key: aisha[key] for key in aisha if key not in ("student_id", "full_name")} == {
        "status": "active",
        "lessons": 4,
        "average_rating": 3.3,
        "homework_rate": 67,
        "homework_reviewed": 3,
        "mistakes_open": 1,
        "attendance_rate": 50,
        "attendance_marked": 4,
        "revision_rate": 50,
        "revision_counted": 2,
    }
    assert (bilal["lessons"], bilal["homework_rate"], bilal["attendance_rate"]) == (1, None, None)

    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": TODAY.isoformat()},
        headers=people.muallim,
    )
    names = [row["full_name"] for row in class_report(client, people.muallim).json()["students"]]
    assert names == ["Aisha Khan"]


def test_p3_class_report_is_muallim_only(client: TestClient, people: People) -> None:
    assert class_report(client, people.parent).status_code == 403
    assert class_report(client, people.student).status_code == 403
    assert client.get(f"{API}/reports/class").status_code == 401
