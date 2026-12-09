"""MU-017 (in MU-051): subjects and the Qur'an surah reference list (D13)."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog
from tests.integration.conftest import People

SUBJECTS = "/api/v1/subjects"
SURAHS = "/api/v1/quran/surahs"
DEFAULTS = ["Noorani Qaida", "Nazra", "Hifz", "Tajweed", "Duas", "Arabic Language"]


def names(response: Any) -> list[str]:
    return [subject["name"] for subject in response.json()]


def add(client: TestClient, people: People, **body: Any) -> Any:
    return client.post(SUBJECTS, json={"name": "Seerah", **body}, headers=people.muallim)


def subject_id(client: TestClient, people: People, name: str) -> str:
    listed = client.get(SUBJECTS, params={"include_inactive": True}, headers=people.muallim)
    found: str = next(s["id"] for s in listed.json() if s["name"] == name)
    return found


@pytest.mark.parametrize("role", ["muallim", "parent", "student"])
def test_everyone_sees_the_seeded_subjects_in_order(
    client: TestClient, people: People, role: str
) -> None:
    response = client.get(SUBJECTS, headers=people.as_role(role))
    assert response.status_code == 200
    assert names(response) == DEFAULTS
    assert response.json()[0]["kind"] == "qaida"


def test_add_a_subject_at_the_end(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    response = add(client, people)

    assert response.status_code == 201
    assert response.json() == {
        "id": response.json()["id"],
        "name": "Seerah",
        "kind": "other",
        "sort_order": 7,
        "is_active": True,
    }
    assert names(client.get(SUBJECTS, headers=people.muallim))[-1] == "Seerah"
    with session_factory() as db:
        actions = db.scalars(select(AuditLog.action).where(AuditLog.entity_type == "subject"))
        assert list(actions) == ["create"]


@pytest.mark.parametrize("name", ["Seerah", "SEERAH", "  seerah  "])
def test_names_are_unique_ignoring_case(client: TestClient, people: People, name: str) -> None:
    add(client, people)
    response = add(client, people, name=name)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "CONFLICT"


def test_rename_to_an_existing_name_conflicts(client: TestClient, people: People) -> None:
    hifz = subject_id(client, people, "Hifz")
    response = client.patch(f"{SUBJECTS}/{hifz}", json={"name": "nazra"}, headers=people.muallim)
    assert response.status_code == 409


def test_rename_keeping_the_same_name_with_new_case(client: TestClient, people: People) -> None:
    hifz = subject_id(client, people, "Hifz")
    response = client.patch(f"{SUBJECTS}/{hifz}", json={"name": "HIFZ"}, headers=people.muallim)
    assert response.status_code == 200
    assert response.json()["name"] == "HIFZ"


def test_rename_reorder_and_deactivate(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    duas = subject_id(client, people, "Duas")
    client.patch(f"{SUBJECTS}/{duas}", json={"sort_order": 0}, headers=people.muallim)
    assert names(client.get(SUBJECTS, headers=people.parent))[0] == "Duas"

    response = client.patch(
        f"{SUBJECTS}/{duas}",
        json={"name": "Daily Duas", "is_active": False},
        headers=people.muallim,
    )
    assert response.status_code == 200
    assert "Daily Duas" not in names(client.get(SUBJECTS, headers=people.muallim))
    with_inactive = client.get(SUBJECTS, params={"include_inactive": True}, headers=people.muallim)
    assert "Daily Duas" in names(with_inactive)
    # Only the Muallim can ask for inactive subjects.
    as_parent = client.get(SUBJECTS, params={"include_inactive": True}, headers=people.parent)
    assert "Daily Duas" not in names(as_parent)
    with session_factory() as db:
        [last] = db.scalars(
            select(AuditLog).where(AuditLog.entity_type == "subject").order_by(AuditLog.id.desc())
        ).all()[:1]
        assert last.changes == {
            "before": {"is_active": True, "name": "Duas"},
            "after": {"is_active": False, "name": "Daily Duas"},
        }


@pytest.mark.parametrize(
    "body",
    [{"name": ""}, {"name": "x" * 81}, {"kind": "poetry"}, {"sort_order": -1}, {"colour": "red"}],
)
def test_invalid_subject_requests(client: TestClient, people: People, body: dict[str, Any]) -> None:
    assert add(client, people, **body).status_code == 422


@pytest.mark.parametrize("role", ["parent", "student"])
def test_only_the_muallim_changes_subjects(client: TestClient, people: People, role: str) -> None:
    hifz = subject_id(client, people, "Hifz")
    assert add(client, people).status_code == 201  # sanity: the Muallim can
    headers = people.as_role(role)
    assert client.post(SUBJECTS, json={"name": "X"}, headers=headers).status_code == 403
    assert (
        client.patch(f"{SUBJECTS}/{hifz}", json={"name": "X"}, headers=headers).status_code == 403
    )


def test_there_is_no_delete(client: TestClient, people: People) -> None:
    hifz = subject_id(client, people, "Hifz")
    assert client.delete(f"{SUBJECTS}/{hifz}", headers=people.muallim).status_code == 405


@pytest.mark.parametrize("role", ["muallim", "parent", "student"])
def test_d13_surah_reference_list(client: TestClient, people: People, role: str) -> None:
    response = client.get(SURAHS, headers=people.as_role(role))

    assert response.status_code == 200
    surahs = response.json()
    assert [surah["id"] for surah in surahs] == list(range(1, 115))
    assert sum(surah["ayah_count"] for surah in surahs) == 6236
    assert surahs[0] == {"id": 1, "name_en": "Al-Fatihah", "name_ar": "الفاتحة", "ayah_count": 7}
    assert surahs[1]["ayah_count"] == 286
    assert surahs[35]["name_en"] == "Ya-Sin"
    assert surahs[113] == {"id": 114, "name_en": "An-Nas", "name_ar": "الناس", "ayah_count": 6}


def test_surahs_need_a_session(client: TestClient) -> None:
    assert client.get(SURAHS).status_code == 401
