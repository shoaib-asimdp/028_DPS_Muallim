"""Database connectivity and session lifecycle against the real test database."""

import uuid
from types import SimpleNamespace
from typing import cast

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from sqlalchemy import (
    Column,
    Engine,
    Integer,
    MetaData,
    Table,
    func,
    inspect,
    make_url,
    select,
    text,
)
from sqlalchemy.orm import Session

from app.db.session import build_session_factory, get_db
from tests.conftest import transactional_session


def fake_request(engine: Engine) -> Request:
    state = SimpleNamespace(session_factory=build_session_factory(engine))
    return cast(Request, SimpleNamespace(app=SimpleNamespace(state=state)))


def probe_table() -> Table:
    return Table(f"probe_{uuid.uuid4().hex[:12]}", MetaData(), Column("id", Integer))


def table_exists(engine: Engine, name: str) -> bool:
    return inspect(engine).has_table(name)


def test_connects_to_the_test_database(engine: Engine, test_database_url: str) -> None:
    with engine.connect() as conn:
        current = conn.execute(text("SELECT current_database()")).scalar_one()
        version = conn.execute(text("SHOW server_version_num")).scalar_one()
    assert current == make_url(test_database_url).database
    assert current.endswith("_test")
    assert int(version) >= 160000  # PostgreSQL 16+


def test_db_session_fixture_is_usable(db_session: Session) -> None:
    assert db_session.execute(text("SELECT 1")).scalar_one() == 1


def test_transactional_session_rolls_back_even_committed_work(engine: Engine) -> None:
    table = probe_table()
    with transactional_session(engine) as session:
        table.create(session.connection())
        session.commit()  # commits only the savepoint; the outer transaction is rolled back
        assert session.execute(select(func.count()).select_from(table)).scalar_one() == 0
    assert not table_exists(engine, table.name)


def test_get_db_closes_session_after_success(engine: Engine) -> None:
    dependency = get_db(fake_request(engine))
    session = next(dependency)
    session.execute(text("SELECT 1"))
    assert session.in_transaction()
    with pytest.raises(StopIteration):
        next(dependency)
    assert not session.in_transaction()


def test_get_db_rolls_back_uncommitted_work_on_error(engine: Engine) -> None:
    table = probe_table()
    dependency = get_db(fake_request(engine))
    session = next(dependency)
    table.create(session.connection())
    with pytest.raises(RuntimeError):
        dependency.throw(RuntimeError("request failed"))
    assert not session.in_transaction()
    assert not table_exists(engine, table.name)


def test_requests_return_connections_to_the_pool(app: FastAPI) -> None:
    with TestClient(app) as client:
        for _ in range(3):
            assert client.get("/api/v1/health").status_code == 200
        assert app.state.engine.pool.checkedout() == 0
