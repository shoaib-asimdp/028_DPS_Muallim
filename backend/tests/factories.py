"""Test data builders. Passwords here are throwaway test values, never real ones."""

from sqlalchemy.orm import Session

from app.core.passwords import hash_password
from app.models import User, UserRole

TEST_PASSWORD = "correct horse battery"  # test-only value


def make_user(
    db: Session,
    *,
    role: UserRole = UserRole.PARENT,
    login_id: str = "parent.one",
    full_name: str = "Test Person",
    phone: str | None = None,
    password: str = TEST_PASSWORD,
) -> User:
    user = User(
        role=role,
        login_id=login_id,
        full_name=full_name,
        phone=phone,
        password_hash=hash_password(password, rounds=4),
    )
    db.add(user)
    db.flush()
    return user
