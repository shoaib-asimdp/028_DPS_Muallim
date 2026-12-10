"""Alembic: single head, clean upgrade/downgrade/upgrade, metadata in sync with the DB."""

from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Engine, create_engine, inspect, text

from alembic import command
from app.db.base import NAMING_CONVENTION
from app.models import Base
from tests.conftest import alembic_config

HEAD = "0014"  # books (MU-070)


def current_revision(url: str) -> str | None:
    engine = create_engine(url)
    try:
        with engine.connect() as conn:
            return MigrationContext.configure(conn).get_current_revision()
    finally:
        engine.dispose()


def test_single_head(test_database_url: str) -> None:
    script = ScriptDirectory.from_config(alembic_config(test_database_url))
    assert script.get_heads() == [HEAD]


def test_upgrade_downgrade_upgrade_cycle(migrated_database: str) -> None:
    cfg = alembic_config(migrated_database)
    assert current_revision(migrated_database) == HEAD

    command.downgrade(cfg, "base")
    assert current_revision(migrated_database) is None

    command.upgrade(cfg, "head")
    assert current_revision(migrated_database) == HEAD


def test_only_approved_tables_exist(engine: Engine) -> None:
    # Product tables arrive with their own stories (DATABASE-DESIGN §7).
    assert set(inspect(engine).get_table_names()) == {
        "alembic_version",
        "users",
        "audit_logs",
        "refresh_tokens",
        "students",
        "parent_student_links",
        "subjects",
        "quran_surahs",
        "progress_entries",
        "attendance_records",
        "homework",
        "mistakes",
        "mistake_corrections",
        "revision_items",
        "notifications",
        "push_devices",
        "meeting_rooms",
        "meeting_invitations",
        "books",
        "book_files",
    }


def test_downgrade_removes_tables_and_enum(migrated_database: str) -> None:
    cfg = alembic_config(migrated_database)
    command.downgrade(cfg, "0001")
    try:
        engine = create_engine(migrated_database)
        try:
            assert set(inspect(engine).get_table_names()) == {"alembic_version"}
            with engine.connect() as conn:
                enum_count = conn.execute(
                    text(
                        "SELECT count(*) FROM pg_type WHERE typname IN "
                        "('user_role', 'student_status', 'guardian_relation', 'subject_kind', "
                        "'lesson_type', 'lesson_outcome', 'attendance_status', 'homework_status', "
                        "'mistake_category', 'mistake_severity', 'mistake_status', "
                        "'correction_result', 'revision_status', 'notification_type', "
                        "'meeting_provider', 'book_source')"
                    )
                ).scalar_one()
            assert enum_count == 0
        finally:
            engine.dispose()
    finally:
        command.upgrade(cfg, "head")


def test_models_match_migrated_schema(engine: Engine) -> None:
    with engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
    assert diff == []


def test_naming_convention_configured() -> None:
    assert Base.metadata.naming_convention == NAMING_CONVENTION
    assert set(NAMING_CONVENTION) == {"ix", "uq", "ck", "fk", "pk"}


def test_migrations_leave_no_open_transactions(engine: Engine) -> None:
    with engine.connect() as conn:
        idle = conn.execute(
            text(
                "SELECT count(*) FROM pg_stat_activity "
                "WHERE datname = current_database() AND state = 'idle in transaction'"
            )
        ).scalar_one()
    assert idle == 0
