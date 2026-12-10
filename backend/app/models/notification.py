"""``notifications`` (DATABASE-DESIGN §3.13): in-app messages to parents and students.

Created in the same transaction as the record they describe; never contain the Muallim's
private notes. Withdrawn (deleted) when that record is voided.
"""

import enum
import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.progress import _pg_enum


class NotificationType(enum.StrEnum):
    HOMEWORK_ASSIGNED = "homework_assigned"
    HOMEWORK_REVIEWED = "homework_reviewed"
    PROGRESS_RECORDED = "progress_recorded"
    MISTAKE_RECORDED = "mistake_recorded"
    MISTAKE_CORRECTED = "mistake_corrected"
    ABSENCE_RECORDED = "absence_recorded"
    REVISION_DUE = "revision_due"
    MEETING_INVITATION = "meeting_invitation"
    GENERAL = "general"


notification_type_enum = _pg_enum(NotificationType, "notification_type")

TITLE_MAX = 120
BODY_MAX = 500


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    recipient_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    student_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("students.id", ondelete="RESTRICT")
    )
    type: Mapped[NotificationType] = mapped_column(notification_type_enum)
    title: Mapped[str] = mapped_column(String(TITLE_MAX))
    body: Mapped[str] = mapped_column(String(BODY_MAX))
    entity_type: Mapped[str | None] = mapped_column(String(40))
    entity_id: Mapped[uuid.UUID | None] = mapped_column()
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # clock_timestamp(): several notifications written in one transaction still sort in order.
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("clock_timestamp()")
    )

    __table_args__ = (
        Index("ix_notifications_recipient_created", "recipient_user_id", text("created_at DESC")),
        Index(
            "ix_notifications_recipient_unread",
            "recipient_user_id",
            postgresql_where=text("read_at IS NULL"),
        ),
        Index("ix_notifications_entity", "entity_type", "entity_id"),
        CheckConstraint("length(btrim(title)) > 0", name="title_not_blank"),
        CheckConstraint("length(btrim(body)) > 0", name="body_not_blank"),
    )

    def __repr__(self) -> str:  # no text in logs
        return f"Notification(id={self.id}, recipient_user_id={self.recipient_user_id})"
