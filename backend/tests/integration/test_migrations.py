"""Alembic: single head, clean upgrade/downgrade/upgrade, metadata in sync with the DB."""

from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Engine, create_engine, inspect, text

from alembic import command
from app.db.base import NAMING_CONVENTION
from app.models import Base
from tests.conftest import alembic_config

BASELINE = "0001"


def current_revision(url: str) -> str | None:
    engine = create_engine(url)
    try:
        with engine.connect() as conn:
            return MigrationContext.configure(conn).get_current_revision()
    finally:
        engine.dispose()


def test_single_head_is_the_baseline(test_database_url: str) -> None:
    script = ScriptDirectory.from_config(alembic_config(test_database_url))
    assert script.get_heads() == [BASELINE]


def test_upgrade_downgrade_upgrade_cycle(migrated_database: str) -> None:
    cfg = alembic_config(migrated_database)
    assert current_revision(migrated_database) == BASELINE

    command.downgrade(cfg, "base")
    assert current_revision(migrated_database) is None

    command.upgrade(cfg, "head")
    assert current_revision(migrated_database) == BASELINE


def test_only_approved_tables_exist(engine: Engine) -> None:
    # MU-002 creates no product tables; they arrive with their own stories.
    assert set(inspect(engine).get_table_names()) == {"alembic_version"}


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
