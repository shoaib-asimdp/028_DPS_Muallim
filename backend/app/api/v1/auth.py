import math
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import AppSettings, CurrentUserDep, DbSession
from app.core.errors import AppError
from app.models import Student, User, UserRole
from app.schemas.auth import (
    ChangePasswordRequest,
    ChildSummary,
    CurrentUser,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    TokenResponse,
)
from app.services import auth as auth_service
from app.services import links
from app.services.auth import IssuedTokens

router = APIRouter(prefix="/auth", tags=["auth"])

_ERROR_RESPONSES: dict[int | str, dict[str, str]] = {
    401: {"description": "Standard error envelope"},
    422: {"description": "Standard error envelope"},
    423: {"description": "Standard error envelope (ACCOUNT_LOCKED)"},
    429: {"description": "Standard error envelope (RATE_LIMITED)"},
}


def _account_locked(error: auth_service.AccountLockedError) -> AppError:
    remaining = max(1, int((error.locked_until - datetime.now(UTC)).total_seconds()))
    minutes = -(-remaining // 60)  # round up
    return AppError(
        423,
        "ACCOUNT_LOCKED",
        f"Too many wrong passwords. Try again in {minutes} minute{'s' if minutes != 1 else ''}.",
        headers={"Retry-After": str(remaining)},
    )


@router.post("/login", response_model=TokenResponse, responses=_ERROR_RESPONSES)
def login_route(
    request: Request, body: LoginRequest, db: DbSession, settings: AppSettings
) -> TokenResponse:
    """Sign in with login ID and password.

    Unknown login ID, wrong password and deactivated account all return the same
    401 INVALID_CREDENTIALS, so the response never reveals which accounts exist.
    After 5 wrong passwords in a row the account is locked for 15 minutes:
    423 ACCOUNT_LOCKED with Retry-After, even for the correct password.
    Too many attempts from one address: 429 RATE_LIMITED with Retry-After (MU-062).
    """
    address = request.client.host if request.client else "unknown"
    wait = request.app.state.login_limiter.hit(address)
    if wait is not None:
        raise AppError(
            429,
            "RATE_LIMITED",
            "Too many sign-in attempts from this network. Try again later.",
            headers={"Retry-After": str(max(1, math.ceil(wait)))},
        )
    try:
        issued = auth_service.login(db, body.login_id, body.password, settings=settings)
    except auth_service.AccountLockedError as error:
        raise _account_locked(error) from None
    except auth_service.InvalidCredentialsError:
        db.commit()  # keep the failed-attempt count (and a new lock)
        raise AppError(
            401,
            "INVALID_CREDENTIALS",
            "The login ID or password is incorrect.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    db.commit()
    return _token_response(db, issued)


def current_user_view(db: Session, user: User) -> CurrentUser:
    """The signed-in user, with linked children (parents) or own record (students)."""
    view = CurrentUser.model_validate(user, from_attributes=True)
    if user.role is UserRole.PARENT:
        view.children = [
            ChildSummary(
                id=link.student.id, full_name=link.student.full_name, status=link.student.status
            )
            for link in links.children_of(db, [user.id]).get(user.id, [])
        ]
    elif user.role is UserRole.STUDENT:
        view.student_id = db.scalar(select(Student.id).where(Student.user_id == user.id))
    return view


def _token_response(db: Session, issued: IssuedTokens) -> TokenResponse:
    return TokenResponse(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        expires_in=issued.expires_in,
        user=current_user_view(db, issued.user),
    )


@router.post("/refresh", response_model=TokenResponse, responses=_ERROR_RESPONSES)
def refresh_route(body: RefreshRequest, db: DbSession, settings: AppSettings) -> TokenResponse:
    """Exchange a refresh token for a new access + refresh token pair.

    The presented token stops working (rotation). Presenting an already-rotated token
    again signs the user out everywhere. Any failure is 401 UNAUTHENTICATED: the app
    then signs in again.
    """
    try:
        issued = auth_service.refresh(db, body.refresh_token, settings=settings)
    except auth_service.InvalidRefreshTokenError as error:
        if error.reuse_detected:
            db.commit()  # keep the revocation even though the request fails
        raise AppError(
            401,
            "UNAUTHENTICATED",
            "Your session has ended. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    db.commit()
    return _token_response(db, issued)


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={401: _ERROR_RESPONSES[401], 422: _ERROR_RESPONSES[422]},
)
def logout_route(
    body: LogoutRequest,
    user: CurrentUserDep,
    db: DbSession,
    everywhere: Annotated[bool, Query(alias="all", description="Sign out on every device")] = False,
) -> Response:
    """Sign out: revoke the presented refresh token, or every session with ``?all=true``."""
    auth_service.logout(db, user, body.refresh_token, everywhere=everywhere)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/change-password", response_model=TokenResponse, responses=_ERROR_RESPONSES)
def change_password_route(
    body: ChangePasswordRequest, user: CurrentUserDep, db: DbSession, settings: AppSettings
) -> TokenResponse:
    """Change the password; required first when ``must_change_password`` is set.

    Returns a new token pair for this device. Every other session ends (refresh tokens
    revoked, ``token_version`` bumped). A wrong current password is a 422, not a 401, so
    the app does not mistake it for an ended session.
    """
    try:
        issued = auth_service.change_password(
            db, user, body.current_password, body.new_password, settings=settings
        )
    except auth_service.AccountLockedError as error:
        raise _account_locked(error) from None
    except auth_service.PasswordChangeError as problem:
        db.commit()  # keep the failed-attempt count for a wrong current password
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The password could not be changed.",
            details=[{"field": problem.field, "issue": problem.issue}],
        ) from None
    db.commit()
    return _token_response(db, issued)


@router.get("/me", response_model=CurrentUser, responses={401: _ERROR_RESPONSES[401]})
def me(user: CurrentUserDep, db: DbSession) -> CurrentUser:
    """The signed-in user; parents also get their linked children, students their record id."""
    return current_user_view(db, user)
