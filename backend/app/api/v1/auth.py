from fastapi import APIRouter

from app.api.deps import AppSettings, CurrentUserDep, DbSession
from app.core.errors import AppError
from app.schemas.auth import CurrentUser, LoginRequest, TokenResponse
from app.services.auth import InvalidCredentialsError, login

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
        issued = login(db, body.login_id, body.password, settings=settings)
    except InvalidCredentialsError:
        raise AppError(
            401,
            "INVALID_CREDENTIALS",
            "The login ID or password is incorrect.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None
    db.commit()
    return TokenResponse(
        access_token=issued.access_token,
        refresh_token=issued.refresh_token,
        expires_in=issued.expires_in,
        user=CurrentUser.model_validate(issued.user, from_attributes=True),
    )


@router.get("/me", response_model=CurrentUser, responses={401: _ERROR_RESPONSES[401]})
def me(user: CurrentUserDep) -> CurrentUser:
    """The signed-in user. Linked children / own student id are added with MU-010+."""
    return CurrentUser.model_validate(user, from_attributes=True)
