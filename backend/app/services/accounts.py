"""Family accounts (MU-052): parents, student logins, password resets, (de)activation.

Works inside the caller's transaction and never commits. Temporary passwords are
returned to the caller once and never stored, logged or audited.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.passwords import generate_temporary_password, hash_password
from app.models import Student, StudentStatus, User, UserRole
from app.services.audit import record_audit
from app.services.auth import revoke_all_sessions
from app.services.students import _escape_like
from app.services.users import LoginIdTakenError, login_id_taken


class AccountNotFoundError(Exception):
    """No such account of the expected kind."""


class AccountRuleError(Exception):
    """The request breaks an account rule; ``field`` names the input at fault."""

    def __init__(self, field: str, issue: str) -> None:
        super().__init__(issue)
        self.field = field
        self.issue = issue


class StudentHasLoginError(Exception):
    """BR3/D3: a student has at most one login."""


@dataclass(frozen=True)
class NewAccount:
    user: User
    temporary_password: str


@dataclass(frozen=True)
class ParentPageResult:
    items: list[User]
    total: int


def _new_user(
    db: Session, *, role: UserRole, login_id: str, full_name: str, phone: str | None, rounds: int
) -> NewAccount:
    if login_id_taken(db, login_id):
        raise LoginIdTakenError
    temporary = generate_temporary_password()
    user = User(
        role=role,
        login_id=login_id,
        full_name=full_name,
        phone=phone,
        password_hash=hash_password(temporary, rounds),
        must_change_password=True,
    )
    try:
        with db.begin_nested():
            db.add(user)
            db.flush()
    except IntegrityError as error:  # a parallel request took the login ID
        constraint = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
        if constraint == "uq_users_login_id_lower":
            raise LoginIdTakenError from None
        raise
    return NewAccount(user=user, temporary_password=temporary)


def _parent_values(parent: User) -> dict[str, Any]:
    return {
        "full_name": parent.full_name,
        "login_id": parent.login_id,
        "phone": "(set)" if parent.phone else None,  # contact details stay out of the log
    }


def create_parent(
    db: Session, actor: User, *, full_name: str, login_id: str, phone: str | None, rounds: int
) -> NewAccount:
    created = _new_user(
        db, role=UserRole.PARENT, login_id=login_id, full_name=full_name, phone=phone, rounds=rounds
    )
    record_audit(
        db,
        actor_user_id=actor.id,
        action="create",
        entity_type="user",
        entity_id=created.user.id,
        changes={"after": {"role": "parent", **_parent_values(created.user)}},
    )
    db.flush()
    return created


def get_parent(db: Session, parent_id: uuid.UUID) -> User:
    parent = db.get(User, parent_id)
    if parent is None or parent.role is not UserRole.PARENT:
        raise AccountNotFoundError
    return parent


def list_parents(
    db: Session, *, q: str | None, active: bool | None, limit: int, offset: int
) -> ParentPageResult:
    """Parents sorted by name; ``q`` matches part of the name or login ID."""
    query = select(User).where(User.role == UserRole.PARENT)
    if active is not None:
        query = query.where(User.is_active.is_(active))
    if q and q.strip():
        pattern = f"%{_escape_like(q.strip())}%"
        query = query.where(
            or_(
                User.full_name.ilike(pattern, escape="\\"),
                User.login_id.ilike(pattern, escape="\\"),
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(func.lower(User.full_name), User.id).limit(limit).offset(offset)
    ).all()
    return ParentPageResult(items=list(items), total=total)


def update_parent(db: Session, actor: User, parent: User, changes: dict[str, Any]) -> User:
    """Only the fields sent change; ``phone=None`` removes the number."""
    if "full_name" in changes and changes["full_name"] is None:
        raise AccountRuleError("full_name", "This field cannot be empty.")
    changed = sorted(
        field
        for field in ("full_name", "phone")
        if field in changes and changes[field] != getattr(parent, field)
    )
    if changed:
        before = _parent_values(parent)
        for field in changed:
            setattr(parent, field, changes[field])
        after = _parent_values(parent)
        record_audit(
            db,
            actor_user_id=actor.id,
            action="update",
            entity_type="user",
            entity_id=parent.id,
            changes={
                "before": {key: before[key] for key in changed},
                "after": {key: after[key] for key in changed},
            },
        )
    db.flush()
    db.refresh(parent)
    return parent


def create_student_login(
    db: Session, actor: User, student: Student, *, login_id: str, rounds: int
) -> NewAccount:
    """Give a student their own login (MU-015). One per student; not for archived ones."""
    if student.user_id is not None:
        raise StudentHasLoginError
    if student.status is StudentStatus.LEFT:
        raise AccountRuleError("student", "Restore the student before creating a login.")
    created = _new_user(
        db,
        role=UserRole.STUDENT,
        login_id=login_id,
        full_name=student.full_name,
        phone=None,  # never stored for students
        rounds=rounds,
    )
    student.user_id = created.user.id
    record_audit(
        db,
        actor_user_id=actor.id,
        action="create",
        entity_type="user",
        entity_id=created.user.id,
        changes={"after": {"role": "student", "login_id": login_id, "student_id": str(student.id)}},
    )
    db.flush()
    return created


def get_student_login(db: Session, student: Student) -> User | None:
    return db.get(User, student.user_id) if student.user_id else None


def get_family_account(db: Session, user_id: uuid.UUID) -> User:
    """A parent or student account. The Muallim's own account is refused (422)."""
    user = db.get(User, user_id)
    if user is None:
        raise AccountNotFoundError
    if user.role is UserRole.MUALLIM:
        raise AccountRuleError(
            "user_id", "The Muallim's own account is changed from the account screen."
        )
    return user


def reset_password(db: Session, actor: User, user: User, *, rounds: int) -> str:
    """New temporary password; every existing session of the user ends."""
    temporary = generate_temporary_password()
    user.password_hash = hash_password(temporary, rounds)
    user.must_change_password = True
    user.failed_login_count = 0
    user.locked_until = None
    revoke_all_sessions(db, user, now=datetime.now(UTC))
    record_audit(
        db,
        actor_user_id=actor.id,
        action="reset_password",
        entity_type="user",
        entity_id=user.id,
    )
    db.flush()
    return temporary


def set_active(db: Session, actor: User, user: User, *, active: bool) -> User:
    """Deactivate (sign-in refused, sessions end) or reactivate an account."""
    if user.is_active == active:
        return user
    user.is_active = active
    if active:
        user.failed_login_count = 0
        user.locked_until = None
    else:
        revoke_all_sessions(db, user, now=datetime.now(UTC))
    record_audit(
        db,
        actor_user_id=actor.id,
        action="activate" if active else "deactivate",
        entity_type="user",
        entity_id=user.id,
        changes={"before": {"is_active": not active}, "after": {"is_active": active}},
    )
    db.flush()
    db.refresh(user)
    return user
