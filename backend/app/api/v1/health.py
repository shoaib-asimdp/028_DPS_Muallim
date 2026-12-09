from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.session import get_db
from app.schemas.health import HealthResponse
from app.services.health import database_is_available

router = APIRouter(tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    responses={503: {"description": "Database unavailable (standard error envelope)"}},
)
def health(db: Annotated[Session, Depends(get_db)]) -> HealthResponse:
    """Liveness + database check. Exposes no version, configuration or credentials."""
    if not database_is_available(db):
        raise AppError(
            503,
            "SERVICE_UNAVAILABLE",
            "The service is temporarily unavailable.",
            [{"field": "db", "issue": "unavailable"}],
        )
    return HealthResponse(status="ok", db="ok")
