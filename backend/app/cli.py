"""Server administration commands (there is no public sign-up).

    python -m app.cli create-muallim
    python -m app.cli export-student STUDENT_ID --out FILE
    python -m app.cli delete-student STUDENT_ID

``create-muallim`` creates the single Muallim account. Name and login ID are asked for, the
password is read without echo and is never accepted as a command-line argument.

``export-student`` and ``delete-student`` answer a family's privacy request (MU-061): the
export is written owner-only and never over an existing file; the deletion lists what it
removes and goes ahead only when the student's full name is typed back.
"""

import argparse
import getpass
import json
import os
import sys
import uuid
from collections.abc import Callable, Sequence
from typing import TextIO

from pydantic import TypeAdapter, ValidationError
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.core.passwords import PasswordPolicyError, validate_password
from app.db.session import build_engine, build_session_factory
from app.schemas.user import FullName, LoginId, MuallimCreate
from app.services import privacy
from app.services.users import (
    LoginIdTakenError,
    MuallimAlreadyExistsError,
    create_muallim,
    login_id_taken,
    muallim_exists,
)

MAX_ATTEMPTS = 3
EXIT_OK = 0
EXIT_FAILED = 1


class CommandAbortedError(Exception):
    """Stop the command with a message for the operator."""


class Console:
    """Terminal input/output, injectable for tests."""

    def __init__(
        self,
        input_fn: Callable[[str], str] = input,
        secret_fn: Callable[[str], str] = getpass.getpass,
        out: TextIO | None = None,
        err: TextIO | None = None,
    ) -> None:
        self.input = input_fn
        self.secret = secret_fn
        self.out = out or sys.stdout
        self.err = err or sys.stderr

    def say(self, message: str) -> None:
        print(message, file=self.out)

    def warn(self, message: str) -> None:
        print(message, file=self.err)


def _ask[T](console: Console, attempts: int, read: Callable[[], T]) -> T:
    """Call ``read`` until it returns; it raises ValueError (shown) to ask again."""
    for _ in range(attempts):
        try:
            return read()
        except ValueError as problem:
            console.warn(f"  {problem}")
    raise CommandAbortedError("Too many invalid attempts; nothing was created.")


def _validated(adapter: TypeAdapter[str], value: str, label: str) -> str:
    try:
        return adapter.validate_python(value)
    except ValidationError:
        raise ValueError(f"{label} is not valid.") from None


_full_name = TypeAdapter(FullName)
_login_id = TypeAdapter(LoginId)


def _prompt_muallim(console: Console, db: Session) -> MuallimCreate:
    def read_name() -> str:
        name = console.input("Full name: ").strip()
        if not name:
            raise ValueError("Full name is required.")
        return _validated(_full_name, name, "Full name (at most 120 characters)")

    def read_login_id() -> str:
        login_id = _validated(
            _login_id,
            console.input("Login ID: ").strip(),
            'Login ID (3-64 letters, digits, ".", "_", "+" or "-")',
        )
        if login_id_taken(db, login_id):
            raise ValueError("That login ID is already in use.")
        return login_id

    def read_password() -> str:
        password = console.secret("Password (10-72 characters, not shown): ")
        try:
            validate_password(password)
        except PasswordPolicyError as problem:
            raise ValueError(str(problem)) from None
        if console.secret("Repeat password: ") != password:
            raise ValueError("Passwords do not match.")
        return password

    full_name = _ask(console, MAX_ATTEMPTS, read_name)
    login_id = _ask(console, MAX_ATTEMPTS, read_login_id)
    password = _ask(console, MAX_ATTEMPTS, read_password)
    return MuallimCreate(full_name=full_name, login_id=login_id, password=password)


def create_muallim_command(
    console: Console, session_factory: sessionmaker[Session], settings: Settings
) -> int:
    with session_factory() as db:
        if muallim_exists(db):
            console.warn(
                "A Muallim account already exists. This application allows only one; "
                "nothing was created."
            )
            return EXIT_FAILED

        console.say("Create the Muallim account.")
        data = _prompt_muallim(console, db)
        try:
            user = create_muallim(db, data, bcrypt_rounds=settings.bcrypt_rounds)
            db.commit()
        except MuallimAlreadyExistsError:
            db.rollback()
            console.warn("A Muallim account already exists; nothing was created.")
            return EXIT_FAILED
        except LoginIdTakenError:
            db.rollback()
            console.warn("That login ID is already in use; nothing was created.")
            return EXIT_FAILED

        console.say(f"Muallim account '{user.login_id}' created. You can now sign in.")
        return EXIT_OK


def export_student_command(
    console: Console, session_factory: sessionmaker[Session], student_id: uuid.UUID, out: str
) -> int:
    with session_factory() as db:
        try:
            data = privacy.export_student(db, student_id)
        except privacy.PrivacyStudentNotFoundError:
            console.warn("No student has that ID; nothing was written.")
            return EXIT_FAILED
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    counts = ", ".join(
        f"{len(data[key])} {key}"
        for key in ("lessons", "attendance", "homework", "mistakes", "revision")
    )
    if out == "-":
        # To standard output, e.g. from Docker:  ... --out - > file  (with umask 077).
        console.out.write(text)
        console.warn(f"Exported {data['student']['full_name']} ({counts}).")
        return EXIT_OK
    try:
        # Owner-only, and never replace a file that is already there.
        handle = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        console.warn(f"{out} already exists; choose another file. Nothing was written.")
        return EXIT_FAILED
    except OSError as problem:
        console.warn(f"Cannot create {out} ({problem.strerror}). Nothing was written.")
        return EXIT_FAILED
    with os.fdopen(handle, "w", encoding="utf-8") as file:
        file.write(text)
    console.say(f"Exported {data['student']['full_name']} to {out} ({counts}).")
    console.say("The file holds personal data: hand it over securely, then delete it.")
    return EXIT_OK


def delete_student_command(
    console: Console, session_factory: sessionmaker[Session], student_id: uuid.UUID
) -> int:
    with session_factory() as db:
        try:
            plan = privacy.plan_deletion(db, student_id)
        except privacy.PrivacyStudentNotFoundError:
            console.warn("No student has that ID; nothing was deleted.")
            return EXIT_FAILED
        name = plan.student.full_name
        console.say(f"This permanently deletes {name} and everything recorded about them:")
        for key, number in plan.counts.items():
            console.say(f"  {key.replace('_', ' ')}: {number}")
        if plan.account_logins:
            console.say(f"  accounts removed: {', '.join(plan.account_logins)}")
        if plan.parents_kept:
            console.say(
                f"  {plan.parents_kept} parent account(s) kept (linked to other children); "
                "only the link is removed"
            )
        console.say(
            "Notifications and audit history about them go too. It cannot be undone here; "
            "backups keep the data until they expire."
        )
        typed = console.input(f"Type the student's full name ({name}) to delete: ").strip()
        if typed != name:
            console.warn("The name did not match; nothing was deleted.")
            return EXIT_FAILED
        try:
            removed = privacy.delete_student(db, plan)
            db.commit()
        except Exception:
            db.rollback()
            console.warn("Deletion failed; nothing was deleted.")
            raise
        console.say(f"Deleted {name}: " + ", ".join(f"{k} {v}" for k, v in removed.items()))
        return EXIT_OK


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description=__doc__.split("\n")[0])
    commands = parser.add_subparsers(dest="command", required=True, metavar="COMMAND")
    commands.add_parser(
        "create-muallim",
        help="create the single Muallim account (the password is asked for, never passed)",
    )
    export = commands.add_parser(
        "export-student", help="write one student's records to a JSON file (privacy request)"
    )
    export.add_argument("student_id", type=uuid.UUID, help="the student's ID")
    export.add_argument(
        "--out", required=True, help="file to create (must not exist), or - for standard output"
    )
    remove = commands.add_parser(
        "delete-student",
        help="permanently delete one student's data and accounts (asks for confirmation)",
    )
    remove.add_argument("student_id", type=uuid.UUID, help="the student's ID")
    return parser


def main(
    argv: Sequence[str] | None = None,
    *,
    console: Console | None = None,
    session_factory: sessionmaker[Session] | None = None,
    settings: Settings | None = None,
) -> int:
    args = build_parser().parse_args(argv)
    console = console or Console()
    settings = settings or get_settings()
    engine = None
    if session_factory is None:
        engine = build_engine(settings.database_url, settings.db_connect_timeout_seconds)
        session_factory = build_session_factory(engine)
    try:
        if args.command == "create-muallim":
            return create_muallim_command(console, session_factory, settings)
        if args.command == "export-student":
            return export_student_command(console, session_factory, args.student_id, args.out)
        if args.command == "delete-student":
            return delete_student_command(console, session_factory, args.student_id)
        raise AssertionError(args.command)  # pragma: no cover - argparse rejects others
    except CommandAbortedError as stop:
        console.warn(str(stop))
        return EXIT_FAILED
    except (KeyboardInterrupt, EOFError):
        console.warn("\nCancelled; nothing was changed.")
        return EXIT_FAILED
    except OperationalError:
        # Never print the connection URL: it contains the database password.
        console.warn(
            "Could not connect to the database. Check DATABASE_URL and that it is running."
        )
        return EXIT_FAILED
    finally:
        if engine is not None:
            engine.dispose()


if __name__ == "__main__":
    sys.exit(main())
