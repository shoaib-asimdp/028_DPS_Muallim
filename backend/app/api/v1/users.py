"""Reset passwords and switch accounts off or on (MU-016). Muallim only.

Only parent and student accounts: the Muallim's own account is refused with 422.
"""

import uuid

from fastapi import APIRouter, Response

from app.api.deps import AppSettings, DbSession, MuallimDep
from app.api.v1.parents import no_store
from app.core.errors import AppError
from app.models import User
from app.schemas.account import AccountOut, AccountUpdate, TemporaryPassword
from app.services import accounts

router = APIRouter(prefix="/users", tags=["users"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 422)
}


def _family_account(db: DbSession, user_id: uuid.UUID) -> User:
    try:
        return accounts.get_family_account(db, user_id)
    except accounts.AccountNotFoundError:
        raise AppError(404, "NOT_FOUND", "Account not found.") from None
    except accounts.AccountRuleError as problem:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "This account cannot be changed here.",
            details=[{"field": problem.field, "issue": problem.issue}],
        ) from None


@router.post("/{user_id}/reset-password", response_model=TemporaryPassword, responses=_ERRORS)
def reset_password(
    user_id: uuid.UUID, user: MuallimDep, db: DbSession, settings: AppSettings, response: Response
) -> TemporaryPassword:
    """New temporary password (returned only here); the account's sessions all end."""
    target = _family_account(db, user_id)
    temporary = accounts.reset_password(db, user, target, rounds=settings.bcrypt_rounds)
    db.commit()
    no_store(response)
    return TemporaryPassword(temporary_password=temporary)


@router.patch("/{user_id}", response_model=AccountOut, responses=_ERRORS)
def update_account(
    user_id: uuid.UUID, body: AccountUpdate, user: MuallimDep, db: DbSession
) -> AccountOut:
    """``is_active: false`` refuses sign-in and ends every session; ``true`` restores access."""
    target = _family_account(db, user_id)
    target = accounts.set_active(db, user, target, active=body.is_active)
    db.commit()
    return AccountOut.model_validate(target, from_attributes=True)
