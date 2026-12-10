"""``meeting_rooms`` and ``meeting_invitations`` (MU-069): online classes.

Each student may have one meeting link (Zoom or Google Meet), and a link belongs to one
student only (``meeting_key`` is unique). An invitation opens the class for that student
for a limited time; the link is shown to the student and their linked parents only while
an invitation is open. Never in notifications, pushes or logs.
"""

import enum
import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin
from app.models.progress import _pg_enum

JOIN_URL_MAX = 500


class MeetingProvider(enum.StrEnum):
    ZOOM = "zoom"
    GOOGLE_MEET = "google_meet"


meeting_provider_enum = _pg_enum(MeetingProvider, "meeting_provider")


class MeetingRoom(TimestampMixin, Base):
    __tablename__ = "meeting_rooms"

    # One room per student.
    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id", ondelete="RESTRICT"), primary_key=True
    )
    provider: Mapped[MeetingProvider] = mapped_column(meeting_provider_enum)
    join_url: Mapped[str] = mapped_column(String(JOIN_URL_MAX))
    # The meeting itself (``zoom:j:<id>``, ``zoom:my:<name>``, ``meet:<code>``): one student only.
    meeting_key: Mapped[str] = mapped_column(String(120), unique=True)
    set_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))

    __table_args__ = (CheckConstraint("join_url LIKE 'https://%'", name="join_url_https"),)

    def __repr__(self) -> str:  # never the link
        return f"MeetingRoom(student_id={self.student_id}, provider={self.provider.value})"


class MeetingInvitation(Base):
    __tablename__ = "meeting_invitations"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"))
    # The room as it was when sent: changing the link later does not change this invitation.
    provider: Mapped[MeetingProvider] = mapped_column(meeting_provider_enum)
    join_url: Mapped[str] = mapped_column(String(JOIN_URL_MAX))
    sent_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    sent_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("clock_timestamp()")
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Ended by the Muallim, replaced by a new invitation, or the link was removed.
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The first time the student (or a linked parent) tapped Join.
    joined_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    joined_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    __table_args__ = (
        # At most one invitation per student that has not been ended.
        Index(
            "uq_meeting_invitations_one_open",
            "student_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
        Index("ix_meeting_invitations_student_sent", "student_id", text("sent_at DESC")),
        CheckConstraint("expires_at > sent_at", name="expires_after_sent"),
        CheckConstraint("joined_by IS NULL OR joined_at IS NOT NULL", name="joined_by_has_time"),
    )

    def __repr__(self) -> str:  # never the link
        return f"MeetingInvitation(id={self.id}, student_id={self.student_id})"
