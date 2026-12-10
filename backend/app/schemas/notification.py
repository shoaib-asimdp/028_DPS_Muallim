"""Notification schemas (MU-058). Everyone reads only their own."""

import uuid
from datetime import datetime

from app.models import NotificationType
from app.schemas.base import APIModel


class NotificationOut(APIModel):
    id: uuid.UUID
    student_id: uuid.UUID | None
    type: NotificationType
    title: str
    body: str
    entity_type: str | None
    entity_id: uuid.UUID | None
    read_at: datetime | None
    created_at: datetime


class NotificationPage(APIModel):
    items: list[NotificationOut]
    total: int
    limit: int
    offset: int


class UnreadCount(APIModel):
    count: int


class MarkedRead(APIModel):
    updated: int
