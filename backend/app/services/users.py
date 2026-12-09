"""Account services. They work inside the caller's transaction and never commit."""

from sqlalchemy import exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.passwords import hash_password
from app.models import User, UserRole
from app.schemas.user import MuallimCreate
from app.services.audit import record_audit


class MuallimAlreadyExistsError(Exception):
    """A Muallim account exists; the application allows only one."""


class LoginIdTakenError(Exception):
    """Another account already uses this login ID (case-insensitive)."""


def muallim_exists(db: Session) -> bool:
    return bool(db.scalar(select(exists().where(User.role == UserRole.MUALLIM))))


def login_id_taken(db: Session, login_id: str) -> bool:
    return bool(db.scalar(select(exists().where(func.lower(User.login_id) == login_id.lower()))))


def create_muallim(db: Session, data: MuallimCreate, *, bcrypt_rounds: int) -> User:
    """Create the single Muallim account and its audit row.

    The Muallim chose their own password at the prompt, so it is not a temporary one
    (``must_change_password`` is false). The database's unique indexes are the final
    guard if two commands run at the same time.
    """
    if muallim_exists(db):
        raise MuallimAlreadyExistsError
    if login_id_taken(db, data.login_id):
        raise LoginIdTakenError

    user = User(
        role=UserRole.MUALLIM,
        login_id=data.login_id,
        full_name=data.full_name,
        password_hash=hash_password(data.password, bcrypt_rounds),
        must_change_password=False,
    )
    try:
        with db.begin_nested():
            db.add(user)
            db.flush()
    except IntegrityError as error:
        constraint = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
        if constraint == "uq_users_single_muallim":
            raise MuallimAlreadyExistsError from None
        if constraint == "uq_users_login_id_lower":
            raise LoginIdTakenError from None
        raise

    record_audit(
        db,
        actor_user_id=None,  # created by a server command, not a signed-in user
        action="create",
        entity_type="user",
        entity_id=user.id,
        changes={"after": {"role": user.role.value, "login_id": user.login_id}},
    )
    db.flush()
    return user
