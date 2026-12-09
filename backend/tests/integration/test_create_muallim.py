"""MU-004: the create-muallim service and command."""

import io
import subprocess
import sys
from collections.abc import Callable, Iterator

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.cli import EXIT_FAILED, EXIT_OK, Console, main
from app.core.config import Settings
from app.core.passwords import verify_password
from app.models import AuditLog, User, UserRole
from app.schemas.user import MuallimCreate
from app.services.users import LoginIdTakenError, MuallimAlreadyExistsError, create_muallim
from tests.conftest import BACKEND_DIR
from tests.factories import make_user

PASSWORD = "correct horse battery"  # test-only value


def muallim_input() -> MuallimCreate:
    return MuallimCreate(full_name="Ustadh Ahmad", login_id="Ahmad", password=PASSWORD)


# --- service -------------------------------------------------------------------------


def test_service_creates_the_muallim_with_a_bcrypt_hash(db_session: Session) -> None:
    user = create_muallim(db_session, muallim_input(), bcrypt_rounds=4)

    assert user.role is UserRole.MUALLIM
    assert user.login_id == "Ahmad"
    assert user.full_name == "Ustadh Ahmad"
    assert user.password_hash.startswith("$2b$04$")
    assert PASSWORD not in user.password_hash
    assert verify_password(PASSWORD, user.password_hash)
    assert user.must_change_password is False  # they chose it themselves
    assert user.is_active is True


def test_service_writes_an_audit_row_without_secrets(db_session: Session) -> None:
    user = create_muallim(db_session, muallim_input(), bcrypt_rounds=4)

    entry = db_session.scalars(select(AuditLog).where(AuditLog.entity_id == user.id)).one()
    assert entry.action == "create"
    assert entry.entity_type == "user"
    assert entry.actor_user_id is None
    assert entry.changes == {"after": {"role": "muallim", "login_id": "Ahmad"}}
    assert "password" not in str(entry.changes)
    assert user.password_hash not in str(entry.changes)


def test_service_refuses_a_second_muallim(db_session: Session) -> None:
    create_muallim(db_session, muallim_input(), bcrypt_rounds=4)

    second = MuallimCreate(full_name="Other", login_id="other", password=PASSWORD)
    with pytest.raises(MuallimAlreadyExistsError):
        create_muallim(db_session, second, bcrypt_rounds=4)
    assert db_session.scalar(select(func.count()).select_from(User)) == 1


def test_service_refuses_a_login_id_in_use_by_another_role(db_session: Session) -> None:
    make_user(db_session, role=UserRole.PARENT, login_id="ahmad")

    with pytest.raises(LoginIdTakenError):
        create_muallim(db_session, muallim_input(), bcrypt_rounds=4)  # "Ahmad" vs "ahmad"


# --- command -------------------------------------------------------------------------


class FakeTerminal:
    """Scripted answers for input() and getpass(); records every prompt and message."""

    def __init__(self, answers: list[str], secrets: list[str]) -> None:
        self._answers: Iterator[str] = iter(answers)
        self._secrets: Iterator[str] = iter(secrets)
        self.prompts: list[str] = []
        self.out = io.StringIO()
        self.err = io.StringIO()

    def _reader(self, source: Iterator[str]) -> Callable[[str], str]:
        def read(prompt: str) -> str:
            self.prompts.append(prompt)
            try:
                return next(source)
            except StopIteration:
                raise EOFError from None

        return read

    def console(self) -> Console:
        return Console(self._reader(self._answers), self._reader(self._secrets), self.out, self.err)

    @property
    def transcript(self) -> str:
        return "\n".join(self.prompts) + self.out.getvalue() + self.err.getvalue()


@pytest.fixture
def run(
    session_factory: sessionmaker[Session], test_settings: Settings
) -> Callable[[FakeTerminal], int]:
    def _run(terminal: FakeTerminal) -> int:
        return main(
            ["create-muallim"],
            console=terminal.console(),
            session_factory=session_factory,
            settings=test_settings,
        )

    return _run


def users(session_factory: sessionmaker[Session]) -> list[User]:
    with session_factory() as db:
        return list(db.scalars(select(User)))


def test_command_creates_the_account(
    run: Callable[[FakeTerminal], int], session_factory: sessionmaker[Session]
) -> None:
    terminal = FakeTerminal(["Ustadh Ahmad", "ahmad"], [PASSWORD, PASSWORD])

    assert run(terminal) == EXIT_OK

    [user] = users(session_factory)
    assert (user.role, user.login_id, user.full_name) == (UserRole.MUALLIM, "ahmad", "Ustadh Ahmad")
    assert verify_password(PASSWORD, user.password_hash)
    assert "Muallim account 'ahmad' created" in terminal.out.getvalue()
    assert PASSWORD not in terminal.transcript


def test_password_is_read_without_echo(run: Callable[[FakeTerminal], int]) -> None:
    terminal = FakeTerminal(["Ustadh Ahmad", "ahmad"], [PASSWORD, PASSWORD])
    run(terminal)
    # Only the name and login ID come from input(); both password prompts use getpass.
    assert terminal.prompts == [
        "Full name: ",
        "Login ID: ",
        "Password (10-72 characters, not shown): ",
        "Repeat password: ",
    ]


def test_second_run_fails_before_asking_anything(
    run: Callable[[FakeTerminal], int], session_factory: sessionmaker[Session]
) -> None:
    assert run(FakeTerminal(["Ustadh Ahmad", "ahmad"], [PASSWORD, PASSWORD])) == EXIT_OK

    second = FakeTerminal(["Someone Else", "other"], [PASSWORD, PASSWORD])
    assert run(second) == EXIT_FAILED

    assert second.prompts == []
    assert "already exists" in second.err.getvalue()
    assert len(users(session_factory)) == 1


def test_invalid_answers_are_asked_again(
    run: Callable[[FakeTerminal], int], session_factory: sessionmaker[Session]
) -> None:
    terminal = FakeTerminal(
        ["", "Ustadh Ahmad", "bad id!", "ahmad"],
        ["short", "correct horse battery", "different password", PASSWORD, PASSWORD],
    )

    assert run(terminal) == EXIT_OK

    errors = terminal.err.getvalue()
    assert "Full name is required." in errors
    assert "Login ID" in errors
    assert "at least 10" in errors
    assert "Passwords do not match." in errors
    assert "short" not in errors
    assert len(users(session_factory)) == 1


def test_login_id_already_used_is_asked_again(
    run: Callable[[FakeTerminal], int], session_factory: sessionmaker[Session]
) -> None:
    with session_factory() as db:
        make_user(db, role=UserRole.PARENT, login_id="ahmad")
        db.commit()

    terminal = FakeTerminal(["Ustadh Ahmad", "AHMAD", "ahmad.k"], [PASSWORD, PASSWORD])
    assert run(terminal) == EXIT_OK
    assert "already in use" in terminal.err.getvalue()


def test_too_many_invalid_passwords_creates_nothing(
    run: Callable[[FakeTerminal], int], session_factory: sessionmaker[Session]
) -> None:
    terminal = FakeTerminal(["Ustadh Ahmad", "ahmad"], ["short", "short2", "short3"])

    assert run(terminal) == EXIT_FAILED
    assert "nothing was created" in terminal.err.getvalue()
    assert users(session_factory) == []


def test_cancel_creates_nothing(
    run: Callable[[FakeTerminal], int], session_factory: sessionmaker[Session]
) -> None:
    terminal = FakeTerminal(["Ustadh Ahmad"], [])  # input ends (Ctrl+D) at the login ID

    assert run(terminal) == EXIT_FAILED
    assert "Cancelled" in terminal.err.getvalue()
    assert users(session_factory) == []


def test_database_errors_never_print_the_connection_url(test_settings: Settings) -> None:
    unreachable = "postgresql+psycopg://muallim:s3cret-pw@127.0.0.1:1/nowhere_test"
    terminal = FakeTerminal([], [])
    settings = test_settings.model_copy(
        update={"database_url": unreachable, "db_connect_timeout_seconds": 1}
    )

    assert main(["create-muallim"], console=terminal.console(), settings=settings) == EXIT_FAILED
    assert "Could not connect to the database" in terminal.err.getvalue()
    assert "s3cret-pw" not in terminal.transcript


def run_module(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-m", "app.cli", *args],
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


def test_password_cannot_be_given_as_an_argument() -> None:
    result = run_module("create-muallim", "--password", "correct horse battery")

    assert result.returncode == 2
    assert "unrecognized arguments" in result.stderr


def test_module_help_lists_the_command() -> None:
    result = run_module("--help")

    assert result.returncode == 0
    assert "create-muallim" in result.stdout
