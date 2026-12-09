"""MU-008: lock and unlock time calculation."""

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

from app.models import User, UserRole
from app.services.auth import LOCKOUT, MAX_FAILED_LOGINS, locked_until, record_failed_attempt

NOW = datetime(2026, 12, 9, 10, 0, tzinfo=UTC)


def make() -> User:
    return User(id=uuid.uuid4(), role=UserRole.PARENT, failed_login_count=0, locked_until=None)


def test_not_locked_without_a_lock_time() -> None:
    assert locked_until(make(), NOW) is None


def test_locked_until_the_moment_it_expires() -> None:
    user = make()
    user.locked_until = NOW + timedelta(minutes=1)
    assert locked_until(user, NOW) == NOW + timedelta(minutes=1)
    assert locked_until(user, NOW + timedelta(minutes=1)) is None  # expiry is exclusive


def test_the_fifth_failure_sets_a_fifteen_minute_lock_and_restarts_the_count() -> None:
    user = make()
    db = MagicMock()
    for attempt in range(1, MAX_FAILED_LOGINS):
        record_failed_attempt(db, user, now=NOW)
        assert (user.failed_login_count, user.locked_until) == (attempt, None)

    record_failed_attempt(db, user, now=NOW)

    assert user.locked_until == NOW + LOCKOUT
    assert user.failed_login_count == 0
    db.add.assert_called_once()  # the audit row
