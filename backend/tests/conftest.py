"""Shared fixtures. Integration tests run against a real PostgreSQL test database.

TEST_DATABASE_URL (from the environment or the repo-root .env) must name a database
ending in ``_test``; the suite refuses to run against anything else.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import pytest
from alembic.config import Config
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, make_url
from sqlalchemy.orm import Session, sessionmaker

from alembic import command
from app.core.config import Settings
from app.db.session import build_engine, get_db
from app.main import create_app

BACKEND_DIR = Path(__file__).resolve().parents[1]
TEST_JWT_SECRET = "test-only-signing-key-0123456789abcdef"  # 38 bytes, never used outside tests


def alembic_config(database_url: str) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", database_url.replace("%", "%%"))
    cfg.attributes["configure_logger"] = False
    return cfg


@contextmanager
def transactional_session(engine: Engine) -> Iterator[Session]:
    """A session whose work is always rolled back, even if the code under test commits."""
    connection = engine.connect()
    outer = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture(scope="session")
def test_database_url() -> str:
    url = Settings().test_database_url
    if not url:
        pytest.exit("TEST_DATABASE_URL is not set (see .env.example)", returncode=2)
    name = make_url(url).database or ""
    if not name.endswith("_test"):
        pytest.exit(f"Refusing to run tests against database {name!r} (must end in _test)", 2)
    return url


@pytest.fixture(scope="session")
def test_settings(test_database_url: str) -> Settings:
    # bcrypt cost 4 keeps tests fast; real environments are forced to use at least 12.
    return Settings(
        env="test",
        database_url=test_database_url,
        cors_origins=[],
        bcrypt_rounds=4,
        jwt_secret=TEST_JWT_SECRET,
    )


@pytest.fixture(scope="session")
def migrated_database(test_database_url: str) -> str:
    command.upgrade(alembic_config(test_database_url), "head")
    return test_database_url


@pytest.fixture(scope="session")
def engine(migrated_database: str) -> Iterator[Engine]:
    eng = build_engine(migrated_database)
    yield eng
    eng.dispose()


@pytest.fixture
def db_session(engine: Engine) -> Iterator[Session]:
    with transactional_session(engine) as session:
        yield session


@pytest.fixture
def session_factory(engine: Engine) -> Iterator[sessionmaker[Session]]:
    """Sessions that may commit (e.g. CLI commands) but whose work is rolled back afterwards."""
    connection = engine.connect()
    outer = connection.begin()
    try:
        yield sessionmaker(
            bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False
        )
    finally:
        outer.rollback()
        connection.close()


@pytest.fixture
def app(test_settings: Settings, migrated_database: str) -> FastAPI:
    return create_app(test_settings)


@pytest.fixture
def client(app: FastAPI, session_factory: sessionmaker[Session]) -> Iterator[TestClient]:
    """Test client whose requests use the test's rolled-back connection.

    Data created through ``session_factory`` (and committed) is visible to the API, and
    everything is rolled back after the test.
    """

    def test_db() -> Iterator[Session]:
        session = session_factory()
        try:
            yield session
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()

    app.dependency_overrides[get_db] = test_db
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client
    app.dependency_overrides.clear()
