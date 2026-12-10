"""Notifications (MU-058): each signed-in user reads and marks only their own (S4).

These writes are self-service: parents and students may call them.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import ActiveUserDep, DbSession
from app.core.errors import AppError
from app.schemas.notification import MarkedRead, NotificationOut, NotificationPage, UnreadCount
from app.schemas.student import Limit, Offset
from app.services import notifications as service

router = APIRouter(prefix="/notifications", tags=["notifications"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 404, 422)
}


@router.get("", response_model=NotificationPage, responses=_ERRORS)
def list_notifications(
    user: ActiveUserDep,
    db: DbSession,
    unread: Annotated[bool, Query(description="Only unread")] = False,
    limit: Annotated[Limit, Query()] = 20,
    offset: Annotated[Offset, Query()] = 0,
) -> NotificationPage:
    """Your notifications, newest first."""
    page = service.list_own(db, user, unread_only=unread, limit=limit, offset=offset)
    return NotificationPage(
        items=[NotificationOut(**service.as_dict(item)) for item in page.items],
        total=page.total,
        limit=limit,
        offset=offset,
    )


@router.get("/unread-count", response_model=UnreadCount, responses=_ERRORS)
def unread_count(user: ActiveUserDep, db: DbSession) -> UnreadCount:
    return UnreadCount(count=service.unread_count(db, user))


@router.post("/read-all", response_model=MarkedRead, responses=_ERRORS)
def mark_all_read(user: ActiveUserDep, db: DbSession) -> MarkedRead:
    """Mark all of your unread notifications as read."""
    updated = service.mark_all_read(db, user)
    db.commit()
    return MarkedRead(updated=updated)


@router.post("/{notification_id}/read", response_model=NotificationOut, responses=_ERRORS)
def mark_read(notification_id: uuid.UUID, user: ActiveUserDep, db: DbSession) -> NotificationOut:
    """Mark one of your notifications as read (404 if it is not yours)."""
    try:
        item = service.mark_read(db, user, notification_id)
    except service.NotificationNotFoundError:
        raise AppError(404, "NOT_FOUND", "Notification not found.") from None
    db.commit()
    return NotificationOut(**service.as_dict(item))
