"""Database rules for users and audit_logs (TESTING-STRATEGY D1, D2)."""

from typing import Any

import pytest
from sqlalchemy import delete, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import AuditLog, User, UserRole
from app.services.audit import record_audit
from tests.factories import make_user


def violated_constraint(error: IntegrityError) -> str | None:
    return getattr(getattr(error.orig, "diag", None), "constraint_name", None)


def test_d1_database_rejects_a_second_muallim(db_session: Session) -> None:
    make_user(db_session, role=UserRole.MUALLIM, login_id="first.muallim")

    with pytest.raises(IntegrityError) as info:
        make_user(db_session, role=UserRole.MUALLIM, login_id="second.muallim")
    assert violated_constraint(info.value) == "uq_users_single_muallim"


def test_many_parents_and_students_are_allowed(db_session: Session) -> None:
    for number in range(3):
        make_user(db_session, role=UserRole.PARENT, login_id=f"parent{number}")
        make_user(db_session, role=UserRole.STUDENT, login_id=f"student{number}")
    assert db_session.scalar(select(text("count(*)")).select_from(User)) == 6


def test_d2_login_ids_are_unique_regardless_of_case(db_session: Session) -> None:
    make_user(db_session, login_id="Aisha.K")

    with pytest.raises(IntegrityError) as info:
        make_user(db_session, login_id="aisha.k")
    assert violated_constraint(info.value) == "uq_users_login_id_lower"


def test_new_user_defaults(db_session: Session) -> None:
    user = make_user(db_session)
    db_session.refresh(user)

    assert user.is_active is True
    assert user.must_change_password is True
    assert user.token_version == 0
    assert user.failed_login_count == 0
    assert user.locked_until is None
    assert user.last_login_at is None
    assert user.created_at is not None
    assert user.created_at.tzinfo is not None


@pytest.mark.parametrize(
    ("overrides", "constraint"),
    [
        ({"login_id": "has space"}, "ck_users_login_id_format"),
        ({"login_id": "ab"}, "ck_users_login_id_format"),
        ({"full_name": "   "}, "ck_users_full_name_not_blank"),
        ({"role": UserRole.STUDENT, "phone": "+923001234567"}, "ck_users_phone_parents_only"),
        ({"role": UserRole.MUALLIM, "phone": "+923001234567"}, "ck_users_phone_parents_only"),
    ],
)
def test_check_constraints(db_session: Session, overrides: dict[str, Any], constraint: str) -> None:
    with pytest.raises(IntegrityError) as info:
        make_user(db_session, **overrides)
    assert violated_constraint(info.value) == constraint


def test_parents_may_have_a_phone_number(db_session: Session) -> None:
    assert make_user(db_session, phone="+923001234567").phone == "+923001234567"


def test_failed_login_count_cannot_go_negative(db_session: Session) -> None:
    user = make_user(db_session)
    with pytest.raises(IntegrityError) as info:
        db_session.execute(update(User).where(User.id == user.id).values(failed_login_count=-1))
    assert violated_constraint(info.value) == "ck_users_failed_login_count_non_negative"


def test_unknown_role_rejected_by_the_enum(db_session: Session) -> None:
    with pytest.raises(Exception, match="user_role"):
        db_session.execute(
            text(
                "INSERT INTO users (id, role, login_id, full_name, password_hash) "
                "VALUES (gen_random_uuid(), 'admin', 'someone', 'X', 'h')"
            )
        )


def test_audit_rows_keep_their_actor(db_session: Session) -> None:
    user = make_user(db_session)
    record_audit(
        db_session, actor_user_id=user.id, action="update", entity_type="user", entity_id=user.id
    )
    db_session.flush()

    with pytest.raises(IntegrityError) as info:
        db_session.execute(delete(User).where(User.id == user.id))
    assert violated_constraint(info.value) == "fk_audit_logs_actor_user_id_users"


def test_audit_ids_are_generated_by_the_database(db_session: Session) -> None:
    first = record_audit(
        db_session, actor_user_id=None, action="a", entity_type="t", entity_id=None
    )
    second = record_audit(
        db_session, actor_user_id=None, action="b", entity_type="t", entity_id=None
    )
    db_session.flush()
    assert first.id < second.id
    assert db_session.get(AuditLog, first.id) is first
