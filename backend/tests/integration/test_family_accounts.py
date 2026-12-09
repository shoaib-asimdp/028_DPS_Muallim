"""MU-052 (MU-013, MU-014, MU-015, MU-016, MU-018): parents, links, student logins, resets."""

import uuid
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog, RefreshToken, User
from tests.integration.conftest import People

API = "/api/v1"
NEW_PASSWORD = "a brand new passphrase"  # test-only value


def create_parent(client: TestClient, people: People, **body: Any) -> Any:
    payload = {"full_name": "Maryam Siddiqui", "login_id": "maryam.s", **body}
    return client.post(f"{API}/parents", json=payload, headers=people.muallim)


def sign_in(client: TestClient, login_id: str, password: str) -> Any:
    return client.post(f"{API}/auth/login", json={"login_id": login_id, "password": password})


def first_sign_in(client: TestClient, login_id: str, temporary: str) -> dict[str, str]:
    """Sign in with the temporary password and replace it, as the app forces."""
    signed_in = sign_in(client, login_id, temporary)
    assert signed_in.status_code == 200, signed_in.text
    assert signed_in.json()["user"]["must_change_password"] is True
    changed = client.post(
        f"{API}/auth/change-password",
        json={"current_password": temporary, "new_password": NEW_PASSWORD},
        headers={"Authorization": f"Bearer {signed_in.json()['access_token']}"},
    )
    assert changed.status_code == 200, changed.text
    return {"Authorization": f"Bearer {changed.json()['access_token']}"}


def audit_for(session_factory: sessionmaker[Session], entity_id: str) -> list[AuditLog]:
    with session_factory() as db:
        return list(
            db.scalars(
                select(AuditLog)
                .where(AuditLog.entity_id == uuid.UUID(entity_id))
                .order_by(AuditLog.id)
            )
        )


def link(client: TestClient, people: People, student: uuid.UUID, parent_id: str) -> Any:
    return client.post(
        f"{API}/students/{student}/parents",
        json={"parent_id": parent_id, "relationship": "father"},
        headers=people.muallim,
    )


# --- parents (MU-013) ---------------------------------------------------------------


def test_muallim_creates_a_parent_who_must_change_the_temporary_password(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    response = create_parent(client, people, phone="+92 300 1234567")

    assert response.status_code == 201
    assert response.headers["cache-control"] == "no-store"
    body = response.json()
    temporary = body["temporary_password"]
    assert body["parent"] | {"id": None, "last_login_at": None} == {
        "id": None,
        "full_name": "Maryam Siddiqui",
        "login_id": "maryam.s",
        "phone": "+92 300 1234567",
        "is_active": True,
        "must_change_password": True,
        "last_login_at": None,
        "children": [],
    }
    with session_factory() as db:
        stored = db.get(User, uuid.UUID(body["parent"]["id"]))
        assert stored is not None
        assert temporary not in stored.password_hash
    # E2E: the parent signs in with it and is forced to replace it.
    headers = first_sign_in(client, "maryam.s", temporary)
    assert client.get(f"{API}/students", headers=headers).json()["total"] == 0
    # The temporary password is never shown again and never audited.
    again = client.get(f"{API}/parents/{body['parent']['id']}", headers=people.muallim)
    assert "temporary_password" not in again.json()
    rows = audit_for(session_factory, body["parent"]["id"])
    assert [row.action for row in rows][:1] == ["create"]
    assert rows[0].changes == {
        "after": {
            "role": "parent",
            "full_name": "Maryam Siddiqui",
            "login_id": "maryam.s",
            "phone": "(set)",
        }
    }
    assert all(temporary not in str(row.changes) for row in rows)


def test_duplicate_login_id_ignoring_case_is_a_conflict(client: TestClient, people: People) -> None:
    assert create_parent(client, people).status_code == 201
    response = create_parent(client, people, login_id="MARYAM.S")
    assert response.status_code == 409
    assert response.json()["error"]["details"][0]["field"] == "login_id"
    # Also against existing accounts of other roles.
    assert create_parent(client, people, login_id="Teacher").status_code == 409


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("login_id", "ab"),
        ("login_id", "has space"),
        ("phone", "call me"),
        ("full_name", ""),
        ("email", "x@example.com"),  # BR8: not collected
    ],
)
def test_parent_input_is_validated(
    client: TestClient, people: People, field: str, value: str
) -> None:
    response = create_parent(client, people, **{field: value})
    assert response.status_code == 422


def test_a_phone_number_works_as_login_id(client: TestClient, people: People) -> None:
    assert create_parent(client, people, login_id="+923001234567").status_code == 201


def test_list_search_and_edit_parents(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    created = create_parent(client, people, phone="0300 1234567").json()["parent"]

    listing = client.get(f"{API}/parents", params={"q": "MARYAM"}, headers=people.muallim).json()
    assert [item["login_id"] for item in listing["items"]] == ["maryam.s"]
    everyone = client.get(f"{API}/parents", headers=people.muallim).json()
    assert everyone["total"] == 3  # parent.a, parent.b, maryam.s
    # parent.a's linked child appears with the relationship.
    parent_a = next(item for item in everyone["items"] if item["login_id"] == "parent.a")
    assert parent_a["children"][0]["full_name"] == "Aisha Khan"
    assert parent_a["children"][0]["relationship"] == "mother"

    edited = client.patch(
        f"{API}/parents/{created['id']}",
        json={"full_name": "Maryam S.", "phone": None},
        headers=people.muallim,
    )
    assert edited.status_code == 200
    assert (edited.json()["full_name"], edited.json()["phone"]) == ("Maryam S.", None)
    update = audit_for(session_factory, created["id"])[-1]
    assert update.changes == {
        "before": {"full_name": "Maryam Siddiqui", "phone": "(set)"},
        "after": {"full_name": "Maryam S.", "phone": None},
    }
    # The login ID is fixed; unknown fields are rejected.
    assert (
        client.patch(
            f"{API}/parents/{created['id']}", json={"login_id": "x.y.z"}, headers=people.muallim
        ).status_code
        == 422
    )


def test_parent_routes_do_not_expose_other_roles(client: TestClient, people: People) -> None:
    teacher = client.get(f"{API}/parents/{people.muallim_id}", headers=people.muallim)
    assert teacher.status_code == 404


@pytest.mark.parametrize("role", ["parent", "student"])
def test_p2_only_the_muallim_reads_parents(client: TestClient, people: People, role: str) -> None:
    headers = people.as_role(role)
    assert client.get(f"{API}/parents", headers=headers).status_code == 403
    assert client.get(f"{API}/parents/{uuid.uuid4()}", headers=headers).status_code == 403
    assert (
        client.get(f"{API}/students/{people.child_a}/parents", headers=headers).status_code == 403
    )


# --- links (MU-014) ---------------------------------------------------------------


def test_d4_d5_link_several_parents_and_children(client: TestClient, people: People) -> None:
    maryam = create_parent(client, people).json()["parent"]["id"]

    assert link(client, people, people.child_a, maryam).status_code == 201
    assert link(client, people, people.child_b, maryam).status_code == 201

    parents = client.get(f"{API}/students/{people.child_a}/parents", headers=people.muallim)
    assert sorted(p["login_id"] for p in parents.json()) == ["maryam.s", "parent.a"]
    detail = client.get(f"{API}/parents/{maryam}", headers=people.muallim).json()
    assert [child["full_name"] for child in detail["children"]] == ["Aisha Khan", "Bilal Ahmed"]


def test_linking_twice_is_a_conflict(client: TestClient, people: People) -> None:
    maryam = create_parent(client, people).json()["parent"]["id"]
    assert link(client, people, people.child_a, maryam).status_code == 201
    assert link(client, people, people.child_a, maryam).status_code == 409


def test_only_active_parent_accounts_can_be_linked(client: TestClient, people: People) -> None:
    # A student's or the Muallim's account is not a parent.
    student_user = client.get(f"{API}/students/{people.child_a}", headers=people.muallim).json()
    for target in (student_user["login"]["user_id"], str(people.muallim_id), str(uuid.uuid4())):
        response = link(client, people, people.child_b, target)
        assert response.status_code == 422, target
        assert response.json()["error"]["details"][0]["field"] == "parent_id"
    maryam = create_parent(client, people).json()["parent"]["id"]
    client.patch(f"{API}/users/{maryam}", json={"is_active": False}, headers=people.muallim)
    assert link(client, people, people.child_b, maryam).status_code == 422


def test_link_gives_access_and_pc6_unlink_ends_it_at_once(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    created = create_parent(client, people).json()
    maryam = created["parent"]["id"]
    headers = first_sign_in(client, "maryam.s", created["temporary_password"])
    assert client.get(f"{API}/students/{people.child_b}", headers=headers).status_code == 404

    link(client, people, people.child_b, maryam)
    seen = client.get(f"{API}/students/{people.child_b}", headers=headers)
    assert seen.status_code == 200
    assert "muallim_notes" not in seen.json()

    unlinked = client.delete(
        f"{API}/students/{people.child_b}/parents/{maryam}", headers=people.muallim
    )
    assert unlinked.status_code == 204
    assert client.get(f"{API}/students/{people.child_b}", headers=headers).status_code == 404
    assert client.get(f"{API}/students", headers=headers).json()["total"] == 0
    actions = [row.action for row in audit_for(session_factory, str(people.child_b))]
    assert actions[-2:] == ["link", "unlink"]
    # Unlinking again: nothing to remove.
    again = client.delete(
        f"{API}/students/{people.child_b}/parents/{maryam}", headers=people.muallim
    )
    assert again.status_code == 404


def test_linking_to_a_missing_student_is_404(client: TestClient, people: People) -> None:
    maryam = create_parent(client, people).json()["parent"]["id"]
    assert link(client, people, uuid.uuid4(), maryam).status_code == 404


# --- MU-018: /auth/me lists only linked children -----------------------------------------


def test_me_lists_only_the_parents_linked_children(client: TestClient, people: People) -> None:
    me = client.get(f"{API}/auth/me", headers=people.parent).json()
    assert me["children"] == [
        {"id": str(people.child_a), "full_name": "Aisha Khan", "status": "active"}
    ]
    assert client.get(f"{API}/auth/me", headers=people.other_parent).json()["children"] == []
    student = client.get(f"{API}/auth/me", headers=people.student).json()
    assert (student["children"], student["student_id"]) == (None, str(people.child_a))


# --- student login (MU-015) -----------------------------------------------------------


def test_create_a_student_login_and_the_student_reads_only_their_record(
    client: TestClient, people: People
) -> None:
    response = client.post(
        f"{API}/students/{people.child_b}/login",
        json={"login_id": "bilal.a"},
        headers=people.muallim,
    )

    assert response.status_code == 201
    assert response.headers["cache-control"] == "no-store"
    login = response.json()["login"]
    assert (login["login_id"], login["must_change_password"]) == ("bilal.a", True)
    detail = client.get(f"{API}/students/{people.child_b}", headers=people.muallim).json()
    assert detail["has_login"] is True
    assert detail["login"]["login_id"] == "bilal.a"

    headers = first_sign_in(client, "bilal.a", response.json()["temporary_password"])
    me = client.get(f"{API}/auth/me", headers=headers).json()
    assert me["student_id"] == str(people.child_b)
    own = client.get(f"{API}/students/{people.child_b}", headers=headers)
    assert own.status_code == 200
    assert "muallim_notes" not in own.json()  # S5
    assert client.get(f"{API}/students/{people.child_a}", headers=headers).status_code == 404


def test_d3_a_student_has_one_login(client: TestClient, people: People) -> None:
    response = client.post(
        f"{API}/students/{people.child_a}/login",
        json={"login_id": "aisha.2"},
        headers=people.muallim,
    )
    assert response.status_code == 409


def test_login_id_must_be_free_and_the_student_current(client: TestClient, people: People) -> None:
    taken = client.post(
        f"{API}/students/{people.child_b}/login",
        json={"login_id": "PARENT.A"},
        headers=people.muallim,
    )
    assert taken.status_code == 409
    client.patch(
        f"{API}/students/{people.child_b}",
        json={"status": "left", "left_on": "2026-06-30"},
        headers=people.muallim,
    )
    archived = client.post(
        f"{API}/students/{people.child_b}/login",
        json={"login_id": "bilal.a"},
        headers=people.muallim,
    )
    assert archived.status_code == 422


# --- reset and deactivate (MU-016) -------------------------------------------------------


def test_reset_password_ends_existing_sessions(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    created = create_parent(client, people).json()
    maryam = created["parent"]["id"]
    headers = first_sign_in(client, "maryam.s", created["temporary_password"])
    refresh = sign_in(client, "maryam.s", NEW_PASSWORD).json()["refresh_token"]

    reset = client.post(f"{API}/users/{maryam}/reset-password", headers=people.muallim)

    assert reset.status_code == 200
    assert reset.headers["cache-control"] == "no-store"
    temporary = reset.json()["temporary_password"]
    assert temporary != created["temporary_password"]
    assert client.get(f"{API}/auth/me", headers=headers).status_code == 401
    assert client.post(f"{API}/auth/refresh", json={"refresh_token": refresh}).status_code == 401
    assert sign_in(client, "maryam.s", NEW_PASSWORD).status_code == 401
    first_sign_in(client, "maryam.s", temporary)
    rows = audit_for(session_factory, maryam)
    assert "reset_password" in [row.action for row in rows]
    assert all(temporary not in str(row.changes) for row in rows)
    with session_factory() as db:
        active = db.scalars(
            select(RefreshToken).where(
                RefreshToken.user_id == uuid.UUID(maryam), RefreshToken.revoked_at.is_(None)
            )
        ).all()
        assert len(active) == 1  # only the session started after the reset


def test_a8_a9_deactivation_blocks_sign_in_and_ends_sessions(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    created = create_parent(client, people).json()
    maryam = created["parent"]["id"]
    headers = first_sign_in(client, "maryam.s", created["temporary_password"])

    off = client.patch(f"{API}/users/{maryam}", json={"is_active": False}, headers=people.muallim)

    assert off.status_code == 200
    assert off.json()["is_active"] is False
    assert client.get(f"{API}/auth/me", headers=headers).status_code == 401  # A9
    assert sign_in(client, "maryam.s", NEW_PASSWORD).json()["error"]["code"] == (
        "INVALID_CREDENTIALS"
    )  # A8
    listed = client.get(f"{API}/parents", params={"active": False}, headers=people.muallim)
    assert [item["login_id"] for item in listed.json()["items"]] == ["maryam.s"]

    on = client.patch(f"{API}/users/{maryam}", json={"is_active": True}, headers=people.muallim)
    assert on.json()["is_active"] is True
    assert sign_in(client, "maryam.s", NEW_PASSWORD).status_code == 200
    actions = [row.action for row in audit_for(session_factory, maryam)]
    assert [a for a in actions if a.endswith("activate")] == ["deactivate", "activate"]


def test_a_student_login_can_be_switched_off(client: TestClient, people: People) -> None:
    detail = client.get(f"{API}/students/{people.child_a}", headers=people.muallim).json()
    user_id = detail["login"]["user_id"]
    response = client.patch(
        f"{API}/users/{user_id}", json={"is_active": False}, headers=people.muallim
    )
    assert response.status_code == 200
    assert client.get(f"{API}/students", headers=people.student).status_code == 401


def test_the_muallims_own_account_is_refused(client: TestClient, people: People) -> None:
    reset = client.post(f"{API}/users/{people.muallim_id}/reset-password", headers=people.muallim)
    off = client.patch(
        f"{API}/users/{people.muallim_id}", json={"is_active": False}, headers=people.muallim
    )
    assert (reset.status_code, off.status_code) == (422, 422)
    assert client.get(f"{API}/auth/me", headers=people.muallim).status_code == 200


def test_unknown_account_is_404(client: TestClient, people: People) -> None:
    assert (
        client.post(
            f"{API}/users/{uuid.uuid4()}/reset-password", headers=people.muallim
        ).status_code
        == 404
    )
