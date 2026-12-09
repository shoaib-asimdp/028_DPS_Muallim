from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.api.deps import AppSettings, CurrentUserDep, DbSession
from app.core.errors import AppError
from app.schemas.auth import (
    ChangePasswordRequest,
    CurrentUser,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    TokenResponse,
)
from app.services import auth as auth_service
from app.services.auth import IssuedTokens

router = APIRouter(prefix="/auth", tags=["auth"])

_ERROR_RESPONSES: dict[int | str, dict[str, str]] = {
    401: {"description": "Standard error envelope"},
    422: {"description": "Standard error envelope"},
}


@router.post("/login", response_model=TokenResponse, responses=_ERROR_RESPONSES)
def login_route(body: LoginRequest, db: DbSession, settings: AppSettings) -> TokenResponse:
    """Sign in with login ID and password.

    Unknown login ID, wrong password and deactivated account all return the same
    401 INVALID_CREDENTIALS, so the response never reveals which accounts exist.
    """
    try:
        issued = auth_service.login(db, body.login_id, body.password, settings=settings)
    except auth_service.InvalidCredentialsError:
        raise AppError(
            401,
            "INVALID_CREDENTIALS",
            "The login ID or password is incorrect.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    db.commit()
    return _token_response(issued)


def _token_response(issued: IssuedTokens) -> TokenResponse:
    return TokenResponse(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        expires_in=issued.expires_in,
        user=CurrentUser.model_validate(issued.user, from_attributes=True),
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
    return _token_response(issued)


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
    except auth_service.PasswordChangeError as problem:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The password could not be changed.",
            details=[{"field": problem.field, "issue": problem.issue}],
        ) from None
    db.commit()
    return _token_response(issued)


@router.get("/me", response_model=CurrentUser, responses={401: _ERROR_RESPONSES[401]})
def me(user: CurrentUserDep) -> CurrentUser:
    """The signed-in user. Linked children / own student id are added with MU-010+."""
    return CurrentUser.model_validate(user, from_attributes=True)
