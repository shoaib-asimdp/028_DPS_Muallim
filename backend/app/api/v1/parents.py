"""Parent accounts (MU-013). Muallim only."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.api.deps import AppSettings, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import User
from app.schemas.account import (
    LinkedChild,
    ParentCreate,
    ParentCreated,
    ParentOut,
    ParentPage,
    ParentUpdate,
)
from app.schemas.student import Limit, Offset
from app.services import accounts, links
from app.services.users import LoginIdTakenError

router = APIRouter(prefix="/parents", tags=["parents"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 409, 422)
}


def not_found() -> AppError:
    return AppError(404, "NOT_FOUND", "Parent not found.")


def login_id_taken() -> AppError:
    return AppError(
        409,
        "CONFLICT",
        "This login ID is already in use.",
        details=[{"field": "login_id", "issue": "Choose a different login ID."}],
    )


def no_store(response: Response) -> None:
    """Responses carrying a temporary password must not be cached anywhere."""
    response.headers["Cache-Control"] = "no-store"


def parent_views(db: DbSession, parents: list[User]) -> list[ParentOut]:
    children = links.children_of(db, [parent.id for parent in parents])
    return [
        ParentOut(
            id=parent.id,
            full_name=parent.full_name,
            login_id=parent.login_id,
            phone=parent.phone,
            is_active=parent.is_active,
            must_change_password=parent.must_change_password,
            last_login_at=parent.last_login_at,
            children=[
                LinkedChild(
                    id=link.student.id,
                    full_name=link.student.full_name,
                    status=link.student.status,
                    relationship=link.relationship,
                )
                for link in children.get(parent.id, [])
            ],
        )
        for parent in parents
    ]


@router.get("", response_model=ParentPage, responses=_ERRORS)
def list_parents(
    user: MuallimDep,
    db: DbSession,
    q: Annotated[str | None, Query(max_length=120, description="Part of name or login ID")] = None,
    active: Annotated[bool | None, Query(description="Only active or only switched-off")] = None,
    limit: Annotated[Limit, Query()] = 20,
    offset: Annotated[Offset, Query()] = 0,
) -> ParentPage:
    """Parents with their linked children, sorted by name."""
    page = accounts.list_parents(db, q=q, active=active, limit=limit, offset=offset)
    return ParentPage(
        items=parent_views(db, page.items), total=page.total, limit=limit, offset=offset
    )


@router.post(
    "", response_model=ParentCreated, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def create_parent(
    body: ParentCreate, user: MuallimDep, db: DbSession, settings: AppSettings, response: Response
) -> ParentCreated:
    """Create a parent with a generated temporary password, returned only here."""
    try:
        created = accounts.create_parent(
            db,
            user,
            full_name=body.full_name,
            login_id=body.login_id,
            phone=body.phone,
            rounds=settings.bcrypt_rounds,
        )
    except LoginIdTakenError:
        raise login_id_taken() from None
    db.commit()
    no_store(response)
    return ParentCreated(
        parent=parent_views(db, [created.user])[0],
        temporary_password=created.temporary_password,
    )


@router.get("/{parent_id}", response_model=ParentOut, responses=_ERRORS)
def get_parent(parent_id: uuid.UUID, user: MuallimDep, db: DbSession) -> ParentOut:
    try:
        parent = accounts.get_parent(db, parent_id)
    except accounts.AccountNotFoundError:
        raise not_found() from None
    return parent_views(db, [parent])[0]


@router.patch("/{parent_id}", response_model=ParentOut, responses=_ERRORS)
def update_parent(
    parent_id: uuid.UUID, body: ParentUpdate, user: MuallimDep, db: DbSession
) -> ParentOut:
    """Edit name or phone. Switch the account off with ``PATCH /users/{id}``."""
    try:
        parent = accounts.get_parent(db, parent_id)
        parent = accounts.update_parent(
            db, user, parent, body.model_dump(include=body.model_fields_set)
        )
    except accounts.AccountNotFoundError:
        raise not_found() from None
    except accounts.AccountRuleError as problem:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The parent could not be updated.",
            details=[{"field": problem.field, "issue": problem.issue}],
        ) from None
    db.commit()
    return parent_views(db, [parent])[0]
