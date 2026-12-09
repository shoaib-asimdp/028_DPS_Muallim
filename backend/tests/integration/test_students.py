"""MU-010, MU-011, MU-012 (in MU-051): create, scoped reads, edit and archive students."""

import uuid
from datetime import date
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog, Student
from tests.integration.conftest import People

STUDENTS = "/api/v1/students"
PUBLIC_KEYS = {"id", "full_name", "enrolled_on", "status", "left_on"}


def create(client: TestClient, people: People, **body: Any) -> Any:
    payload = {"full_name": "Zaid Ali", "enrolled_on": "2026-03-01", **body}
    return client.post(STUDENTS, json=payload, headers=people.muallim)


def audit_rows(session_factory: sessionmaker[Session], student_id: str) -> list[AuditLog]:
    with session_factory() as db:
        return list(
            db.scalars(
                select(AuditLog)
                .where(AuditLog.entity_id == uuid.UUID(student_id))
                .order_by(AuditLog.id)
            )
        )


# --- create (MU-010) -----------------------------------------------------------------


def test_muallim_creates_an_active_student(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    response = create(client, people, full_name="  Zaid Ali ", muallim_notes="Shy at first")

    assert response.status_code == 201
    body = response.json()
    assert body["full_name"] == "Zaid Ali"
    assert body["status"] == "active"
    assert body["left_on"] is None
    assert body["muallim_notes"] == "Shy at first"
    assert body["has_login"] is False  # a student can exist without a login
    # V10: exactly one audit row; private notes are not copied into it.
    [entry] = audit_rows(session_factory, body["id"])
    assert (entry.action, entry.actor_user_id) == ("create", people.muallim_id)
    assert entry.changes is not None
    assert entry.changes["after"]["muallim_notes"] == "(set)"


def test_blank_notes_are_stored_as_none(client: TestClient, people: People) -> None:
    assert create(client, people, muallim_notes="   ").json()["muallim_notes"] is None


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"date_of_birth": "2015-01-01"}, "date_of_birth"),  # V1 + BR8
        ({"phone": "+923001234567"}, "phone"),
        ({"email": "a@b.c"}, "email"),
        ({"status": "left"}, "status"),  # new students always start active
        ({"full_name": ""}, "full_name"),  # V2
        ({"full_name": "x" * 121}, "full_name"),  # V3
        ({"enrolled_on": "not-a-date"}, "enrolled_on"),
        ({"enrolled_on": None}, "enrolled_on"),
        ({"muallim_notes": "x" * 2001}, "muallim_notes"),
    ],
)
def test_invalid_create_requests(
    client: TestClient, people: People, body: dict[str, Any], field: str
) -> None:
    response = create(client, people, **body)
    assert response.status_code == 422
    fields = {detail["field"] for detail in response.json()["error"]["details"]}
    assert any(field in name for name in fields), fields


def test_missing_enrolment_date(client: TestClient, people: People) -> None:
    response = client.post(STUDENTS, json={"full_name": "Zaid"}, headers=people.muallim)
    assert response.status_code == 422


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_creates_students(client: TestClient, people: People, role: str) -> None:
    response = client.post(
        STUDENTS,
        json={"full_name": "Zaid", "enrolled_on": "2026-03-01"},
        headers=people.as_role(role),
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"


# --- list and read (MU-011) ------------------------------------------------------------


def names(response: Any) -> list[str]:
    return [item["full_name"] for item in response.json()["items"]]


def test_muallim_lists_everyone_sorted_by_name(client: TestClient, people: People) -> None:
    create(client, people, full_name="aamir")
    response = client.get(STUDENTS, headers=people.muallim)

    assert response.status_code == 200
    assert names(response) == ["aamir", "Aisha Khan", "Bilal Ahmed"]
    assert response.json()["total"] == 3
    assert response.json()["items"][1]["muallim_notes"] == "Needs help with makharij"


def test_pc4_parent_sees_only_linked_children(client: TestClient, people: People) -> None:
    response = client.get(STUDENTS, headers=people.parent)
    assert names(response) == ["Aisha Khan"]
    assert set(response.json()["items"][0]) == PUBLIC_KEYS  # PC7: no private notes


def test_parent_without_children_sees_none(client: TestClient, people: People) -> None:
    assert client.get(STUDENTS, headers=people.other_parent).json()["items"] == []


def test_s3_student_sees_exactly_themself(client: TestClient, people: People) -> None:
    response = client.get(STUDENTS, headers=people.student)
    assert names(response) == ["Aisha Khan"]
    assert set(response.json()["items"][0]) == PUBLIC_KEYS


def test_filters_cannot_widen_the_scope(client: TestClient, people: People) -> None:
    response = client.get(STUDENTS, params={"status": "all", "q": "Bilal"}, headers=people.parent)
    assert response.json()["items"] == []


def test_search_ignores_case_and_treats_wildcards_literally(
    client: TestClient, people: People
) -> None:
    create(client, people, full_name="Sara_100%")
    assert names(client.get(STUDENTS, params={"q": "aisha"}, headers=people.muallim)) == [
        "Aisha Khan"
    ]
    assert names(client.get(STUDENTS, params={"q": "%"}, headers=people.muallim)) == ["Sara_100%"]
    assert names(client.get(STUDENTS, params={"q": "a_1"}, headers=people.muallim)) == ["Sara_100%"]


def test_pagination(client: TestClient, people: People) -> None:
    for letter in "CDE":
        create(client, people, full_name=f"{letter} student")
    page = client.get(STUDENTS, params={"limit": 2, "offset": 2}, headers=people.muallim).json()
    assert page["total"] == 5
    assert [item["full_name"] for item in page["items"]] == ["C student", "D student"]
    assert (page["limit"], page["offset"]) == (2, 2)


@pytest.mark.parametrize(
    "params", [{"limit": 0}, {"limit": 101}, {"offset": -1}, {"status": "deleted"}]
)
def test_invalid_list_parameters(
    client: TestClient, people: People, params: dict[str, Any]
) -> None:
    assert client.get(STUDENTS, params=params, headers=people.muallim).status_code == 422


def test_reading_one_student(client: TestClient, people: People) -> None:
    as_muallim = client.get(f"{STUDENTS}/{people.child_a}", headers=people.muallim).json()
    as_parent = client.get(f"{STUDENTS}/{people.child_a}", headers=people.parent).json()
    as_student = client.get(f"{STUDENTS}/{people.child_a}", headers=people.student).json()

    assert as_muallim["muallim_notes"] == "Needs help with makharij"
    assert as_muallim["has_login"] is True
    assert set(as_parent) == set(as_student) == PUBLIC_KEYS


@pytest.mark.parametrize("role", ["parent", "student", "other_parent"])
def test_out_of_scope_student_is_not_found(client: TestClient, people: People, role: str) -> None:
    """PC2 / S2: someone else's student looks exactly like a missing one."""
    target = people.child_b if role != "other_parent" else people.child_a
    other = client.get(f"{STUDENTS}/{target}", headers=people.as_role(role))
    missing = client.get(f"{STUDENTS}/{uuid.uuid4()}", headers=people.as_role(role))

    for response in (other, missing):
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"
    assert other.json()["error"]["message"] == missing.json()["error"]["message"]


def test_malformed_student_id(client: TestClient, people: People) -> None:
    assert client.get(f"{STUDENTS}/not-a-uuid", headers=people.muallim).status_code == 422


# --- edit and archive (MU-012) ---------------------------------------------------------


def patch(client: TestClient, people: People, student_id: Any, **body: Any) -> Any:
    return client.patch(f"{STUDENTS}/{student_id}", json=body, headers=people.muallim)


def test_edit_details_with_before_and_after_audit(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    response = patch(client, people, people.child_b, full_name="Bilal Ahmad", status="paused")

    assert response.status_code == 200
    assert response.json()["full_name"] == "Bilal Ahmad"
    assert response.json()["status"] == "paused"
    [entry] = audit_rows(session_factory, str(people.child_b))
    assert entry.action == "update"
    assert entry.changes == {
        "before": {"full_name": "Bilal Ahmed", "status": "active"},
        "after": {"full_name": "Bilal Ahmad", "status": "paused"},
    }


def test_fields_not_sent_are_kept(client: TestClient, people: People) -> None:
    body = patch(client, people, people.child_a, full_name="Aisha K.").json()
    assert body["muallim_notes"] == "Needs help with makharij"
    assert body["enrolled_on"] == "2026-01-10"


def test_notes_can_be_cleared(client: TestClient, people: People) -> None:
    assert patch(client, people, people.child_a, muallim_notes=None).json()["muallim_notes"] is None


def test_archive_and_find_with_the_filter(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    response = patch(client, people, people.child_b, status="left", left_on="2026-06-30")
    assert response.status_code == 200
    assert response.json()["left_on"] == "2026-06-30"

    default = client.get(STUDENTS, headers=people.muallim)
    archived = client.get(STUDENTS, params={"status": "left"}, headers=people.muallim)
    everyone = client.get(STUDENTS, params={"status": "all"}, headers=people.muallim)
    assert names(default) == ["Aisha Khan"]
    assert names(archived) == ["Bilal Ahmed"]
    assert names(everyone) == ["Aisha Khan", "Bilal Ahmed"]
    [entry] = audit_rows(session_factory, str(people.child_b))
    assert entry.action == "archive"


def test_s6_archived_student_and_their_parent_still_see_them(
    client: TestClient, people: People
) -> None:
    patch(client, people, people.child_a, status="left", left_on="2026-06-30")
    for role in ("parent", "student"):
        response = client.get(STUDENTS, headers=people.as_role(role))
        assert names(response) == ["Aisha Khan"]
        assert (
            client.get(f"{STUDENTS}/{people.child_a}", headers=people.as_role(role)).status_code
            == 200
        )


def test_restoring_an_archived_student_clears_the_leaving_date(
    client: TestClient, people: People
) -> None:
    patch(client, people, people.child_b, status="left", left_on="2026-06-30")
    body = patch(client, people, people.child_b, status="active").json()
    assert (body["status"], body["left_on"]) == ("active", None)


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"status": "left"}, "left_on"),
        ({"left_on": "2026-06-30"}, "left_on"),
        ({"status": "left", "left_on": "2025-12-31"}, "left_on"),  # before enrolment
        ({"full_name": None}, "full_name"),
        ({"enrolled_on": None}, "enrolled_on"),
        ({"status": None}, "status"),
        ({"status": "deleted"}, "status"),
        ({"user_id": str(uuid.uuid4())}, "user_id"),
    ],
)
def test_invalid_edits_change_nothing(
    client: TestClient,
    people: People,
    session_factory: sessionmaker[Session],
    body: dict[str, Any],
    field: str,
) -> None:
    response = patch(client, people, people.child_b, **body)

    assert response.status_code == 422
    assert any(field in detail["field"] for detail in response.json()["error"]["details"])
    assert audit_rows(session_factory, str(people.child_b)) == []
    with session_factory() as db:
        student = db.get(Student, people.child_b)
        assert student is not None
        assert (student.status.value, student.left_on) == ("active", None)


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_edits(client: TestClient, people: People, role: str) -> None:
    response = client.patch(
        f"{STUDENTS}/{people.child_a}", json={"full_name": "x"}, headers=people.as_role(role)
    )
    assert response.status_code == 403


def test_editing_a_missing_student(client: TestClient, people: People) -> None:
    assert patch(client, people, uuid.uuid4(), full_name="x").status_code == 404


def test_there_is_no_delete_route(client: TestClient, people: People) -> None:
    response = client.delete(f"{STUDENTS}/{people.child_b}", headers=people.muallim)
    assert response.status_code == 405


def test_d6_database_refuses_deleting_a_student_with_records(
    people: People, session_factory: sessionmaker[Session]
) -> None:
    """D6: rows that reference a student (here its parent link) block deleting it."""
    with session_factory() as db, pytest.raises(IntegrityError):
        db.execute(delete(Student).where(Student.id == people.child_a))


def test_d3_one_login_per_student(session_factory: sessionmaker[Session], people: People) -> None:
    with session_factory() as db:
        login_owner = db.get(Student, people.child_a)
        assert login_owner is not None
        db.add(Student(full_name="Copy", enrolled_on=date(2026, 1, 1), user_id=login_owner.user_id))
        with pytest.raises(IntegrityError):
            db.flush()


def test_database_requires_a_leaving_date_when_archived(
    session_factory: sessionmaker[Session],
) -> None:
    with session_factory() as db:
        db.add(Student(full_name="X", enrolled_on=date(2026, 1, 1), status="left"))
        with pytest.raises(IntegrityError):
            db.flush()
