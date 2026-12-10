"""MU-061 (MU-050): export and delete one student's data from the command line."""

import io
import json
import stat
import uuid
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, sessionmaker

from app.cli import EXIT_FAILED, EXIT_OK, Console, main
from app.core.config import Settings
from app.models import (
    AttendanceRecord,
    AuditLog,
    Homework,
    MeetingInvitation,
    MeetingRoom,
    Mistake,
    MistakeCorrection,
    Notification,
    ParentStudentLink,
    ProgressEntry,
    RevisionItem,
    Student,
    User,
)
from tests.integration.conftest import People
from tests.integration.test_progress import record as record_lesson
from tests.integration.test_reports import fill

API = "/api/v1"
SETTINGS = Settings(env="test", database_url="postgresql+psycopg://x@localhost/x_test")
STUDENT_TABLES: list[Any] = [
    ProgressEntry,
    AttendanceRecord,
    Homework,
    Mistake,
    RevisionItem,
    Notification,
    ParentStudentLink,
    MeetingInvitation,
    MeetingRoom,
]


class Terminal:
    def __init__(self, answer: str = "") -> None:
        self.out = io.StringIO()
        self.err = io.StringIO()
        self.console = Console(
            input_fn=lambda _: answer, secret_fn=lambda _: "", out=self.out, err=self.err
        )


def run(
    session_factory: sessionmaker[Session], *argv: str, answer: str = ""
) -> tuple[int, Terminal]:
    terminal = Terminal(answer)
    code = main(
        list(argv), console=terminal.console, session_factory=session_factory, settings=SETTINGS
    )
    return code, terminal


def counts(session_factory: sessionmaker[Session], student: uuid.UUID) -> dict[str, int]:
    with session_factory() as db:
        result = {
            model.__tablename__: db.scalar(
                select(func.count()).select_from(model).where(model.student_id == student)
            )
            or 0
            for model in STUDENT_TABLES
        }
        result["students"] = db.scalar(select(func.count()).where(Student.id == student)) or 0
        return result


def user_id(session_factory: sessionmaker[Session], login_id: str) -> uuid.UUID | None:
    with session_factory() as db:
        return db.scalar(select(User.id).where(User.login_id == login_id))


@pytest.fixture
def filled(client: TestClient, people: People) -> People:
    """Aisha has a full history (with a voided lesson, a moved revision, checks and
    notifications, and an online class she joined); Bilal has a lesson of his own."""
    fill(client, people)
    room = {"provider": "zoom", "join_url": "https://zoom.us/j/81234567890?pwd=x1"}
    student = f"{API}/students/{people.child_a}"
    client.put(f"{student}/meeting-room", json=room, headers=people.muallim)
    invitation = client.post(f"{student}/meeting-invitations", json={}, headers=people.muallim)
    joined = f"{student}/meeting-invitations/{invitation.json()['id']}/joined"
    assert client.post(joined, headers=people.student).status_code == 200
    return people


# --- export ---------------------------------------------------------------------------------


def test_export_holds_only_that_students_records(
    filled: People, session_factory: sessionmaker[Session], tmp_path: Path
) -> None:
    out = tmp_path / "aisha.json"
    code, terminal = run(session_factory, "export-student", str(filled.child_a), "--out", str(out))
    assert code == EXIT_OK, terminal.err.getvalue()
    assert stat.S_IMODE(out.stat().st_mode) == 0o600
    text_ = out.read_text(encoding="utf-8")
    data = json.loads(text_)

    assert data["format"] == 1
    assert data["student"]["full_name"] == "Aisha Khan"
    assert data["student"]["muallim_notes"] == "Needs help with makharij"
    assert data["login"]["login_id"] == "student.a"
    assert data["parents"] == [
        {
            "full_name": "Test Person",
            "login_id": "parent.a",
            "phone": None,
            "relationship": "mother",
        }
    ]
    sizes = {key: len(data[key]) for key in ("lessons", "homework", "mistakes", "revision")}
    assert sizes == counts_of_export(session_factory, filled.child_a)
    assert len(data["attendance"]) == 4
    assert any(lesson["voided_at"] and lesson["void_reason"] for lesson in data["lessons"])
    assert {lesson["subject"] for lesson in data["lessons"]} == {"Hifz"}
    assert sum(len(m["checks"]) for m in data["mistakes"]) == 2
    assert data["notifications"]
    assert data["meeting_link"]["join_url"] == "https://zoom.us/j/81234567890?pwd=x1"
    assert data["meeting_link"]["provider"] == "zoom"
    assert [c["joined_at"] is not None for c in data["online_classes"]] == [True]
    # Nothing secret, nothing about anyone else.
    for forbidden in (
        "password_hash",
        "token",
        str(filled.child_b),
        "Bilal",
        str(filled.muallim_id),
    ):
        assert forbidden not in text_
    assert "Exported Aisha Khan" in terminal.out.getvalue()


def counts_of_export(session_factory: sessionmaker[Session], student: uuid.UUID) -> dict[str, int]:
    found = counts(session_factory, student)
    return {
        "lessons": found["progress_entries"],
        "homework": found["homework"],
        "mistakes": found["mistakes"],
        "revision": found["revision_items"],
    }


def test_export_never_overwrites_and_needs_a_real_student(
    people: People, session_factory: sessionmaker[Session], tmp_path: Path
) -> None:
    out = tmp_path / "existing.json"
    out.write_text("keep me")
    code, terminal = run(session_factory, "export-student", str(people.child_a), "--out", str(out))
    assert code == EXIT_FAILED
    assert out.read_text() == "keep me"
    assert "already exists" in terminal.err.getvalue()

    missing = tmp_path / "missing.json"
    code, terminal = run(
        session_factory, "export-student", str(uuid.uuid4()), "--out", str(missing)
    )
    assert code == EXIT_FAILED
    assert not missing.exists()


def test_export_to_standard_output_and_unwritable_paths(
    people: People, session_factory: sessionmaker[Session], tmp_path: Path
) -> None:
    code, terminal = run(session_factory, "export-student", str(people.child_a), "--out", "-")
    assert code == EXIT_OK
    assert json.loads(terminal.out.getvalue())["student"]["full_name"] == "Aisha Khan"
    assert "Exported Aisha Khan" in terminal.err.getvalue()  # the message stays off the JSON

    blocked = tmp_path / "no-such-dir" / "file.json"
    code, terminal = run(
        session_factory, "export-student", str(people.child_a), "--out", str(blocked)
    )
    assert code == EXIT_FAILED
    assert "Cannot create" in terminal.err.getvalue()


# --- deletion -------------------------------------------------------------------------------


def test_a_wrong_name_deletes_nothing(
    filled: People, session_factory: sessionmaker[Session]
) -> None:
    before = counts(session_factory, filled.child_a)
    code, terminal = run(
        session_factory, "delete-student", str(filled.child_a), answer="aisha khan"
    )
    assert code == EXIT_FAILED
    assert "did not match" in terminal.err.getvalue()
    assert counts(session_factory, filled.child_a) == before
    assert "lessons: 6" in terminal.out.getvalue()  # four in the period, one before, one voided
    assert "accounts removed: student.a, parent.a" in terminal.out.getvalue()


def test_deletion_removes_the_student_and_leaves_everyone_else(
    client: TestClient, filled: People, session_factory: sessionmaker[Session]
) -> None:
    # The family's own account events (a sign-in) go with their accounts.
    with session_factory() as db:
        for login in ("parent.a", "student.a"):
            db.add(
                AuditLog(
                    actor_user_id=user_id(session_factory, login),
                    action="login",
                    entity_type="user",
                    entity_id=None,
                )
            )
        db.commit()
    bilal_before = counts(session_factory, filled.child_b)
    assert bilal_before["progress_entries"] == 1
    code, terminal = run(
        session_factory, "delete-student", str(filled.child_a), answer="Aisha Khan"
    )
    assert code == EXIT_OK, terminal.err.getvalue()

    assert set(counts(session_factory, filled.child_a).values()) == {0}
    assert counts(session_factory, filled.child_b) == bilal_before
    assert user_id(session_factory, "student.a") is None
    assert user_id(session_factory, "parent.a") is None
    assert user_id(session_factory, "teacher") is not None
    with session_factory() as db:
        assert db.scalar(select(func.count()).select_from(MistakeCorrection)) == 0
        leftovers = db.scalar(
            text(
                "SELECT count(*) FROM audit_logs WHERE changes::text ILIKE '%aisha%' "
                "OR entity_id = :student"
            ),
            {"student": filled.child_a},
        )
        assert leftovers == 0
        assert (
            db.scalar(
                text(
                    "SELECT count(*) FROM notifications "
                    "WHERE title ILIKE '%aisha%' OR body ILIKE '%aisha%'"
                )
            )
            == 0
        )
        entry = db.scalars(select(AuditLog).where(AuditLog.action == "delete_student_data")).one()
        assert entry.entity_id is None
        assert entry.actor_user_id is None
        assert entry.changes is not None
        assert entry.changes["removed"]["lessons"] == 6
        assert entry.changes["removed"]["accounts"] == 2
        assert "Aisha" not in json.dumps(entry.changes)
    # Their old sign-ins no longer work; the Muallim's still does.
    assert client.get(f"{API}/auth/me", headers=filled.parent).status_code == 401
    assert client.get(f"{API}/auth/me", headers=filled.muallim).status_code == 200
    assert client.get(f"{API}/students/{filled.child_b}", headers=filled.muallim).status_code == 200


def test_a_parent_with_another_child_is_kept(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    parent = user_id(session_factory, "parent.a")
    with session_factory() as db:
        db.add(
            ParentStudentLink(
                parent_user_id=parent, student_id=people.child_b, relationship="mother"
            )
        )
        db.commit()
    record_lesson(client, people, people.child_b)

    code, terminal = run(
        session_factory, "delete-student", str(people.child_a), answer="Aisha Khan"
    )
    assert code == EXIT_OK, terminal.err.getvalue()
    assert "1 parent account(s) kept" in terminal.out.getvalue()
    assert user_id(session_factory, "parent.a") == parent
    assert user_id(session_factory, "student.a") is None
    response = client.get(f"{API}/students/{people.child_b}/progress", headers=people.parent)
    assert response.status_code == 200
    assert response.json()["total"] == 1


def test_deleting_an_unknown_student_changes_nothing(
    people: People, session_factory: sessionmaker[Session]
) -> None:
    code, terminal = run(session_factory, "delete-student", str(uuid.uuid4()), answer="x")
    assert code == EXIT_FAILED
    assert "nothing was deleted" in terminal.err.getvalue()
    assert counts(session_factory, people.child_a)["students"] == 1


def test_there_is_no_http_route_for_deletion(client: TestClient, people: People) -> None:
    response = client.delete(f"{API}/students/{people.child_a}", headers=people.muallim)
    assert response.status_code == 405
