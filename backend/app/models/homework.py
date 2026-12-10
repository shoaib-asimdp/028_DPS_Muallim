"""``homework`` (DATABASE-DESIGN §3.8): assigned practice with a due date and a review.

Never deleted: a wrong item is voided with a reason (hidden from parents and students).
Reviewed homework cannot go back to ``assigned``; its review can be corrected. Audited.
"""

import enum
import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin
from app.models.progress import _pg_enum


class HomeworkStatus(enum.StrEnum):
    ASSIGNED = "assigned"
    COMPLETED = "completed"
    INCOMPLETE = "incomplete"
    EXCUSED = "excused"


homework_status_enum = _pg_enum(HomeworkStatus, "homework_status")


class Homework(TimestampMixin, Base):
    __tablename__ = "homework"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"))
    subject_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("subjects.id", ondelete="RESTRICT")
    )
    title: Mapped[str] = mapped_column(String(200))
    instructions: Mapped[str | None] = mapped_column(String(2000))
    assigned_on: Mapped[date] = mapped_column(Date)
    due_on: Mapped[date] = mapped_column(Date)
    status: Mapped[HomeworkStatus] = mapped_column(
        homework_status_enum, server_default=HomeworkStatus.ASSIGNED.value
    )
    reviewed_on: Mapped[date | None] = mapped_column(Date)
    quality_rating: Mapped[int | None] = mapped_column(SmallInteger)
    review_remarks: Mapped[str | None] = mapped_column(String(2000))
    recorded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    void_reason: Mapped[str | None] = mapped_column(String(300))
    # A linked parent marked it as seen (MU-065): the first time only.
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    seen_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    __table_args__ = (
        Index("ix_homework_student_due", "student_id", "due_on"),
        Index(
            "ix_homework_open_due",
            "due_on",
            postgresql_where=text("status = 'assigned' AND voided_at IS NULL"),
        ),
        CheckConstraint("due_on >= assigned_on", name="due_after_assigned"),  # D8
        CheckConstraint("status = 'assigned' OR reviewed_on IS NOT NULL", name="reviewed_on_set"),
        CheckConstraint(
            "quality_rating IS NULL OR quality_rating BETWEEN 1 AND 5", name="rating_range"
        ),
        CheckConstraint("(voided_at IS NULL) = (void_reason IS NULL)", name="void_reason_required"),
        CheckConstraint("length(btrim(title)) > 0", name="title_not_blank"),
        CheckConstraint("seen_by IS NULL OR seen_at IS NOT NULL", name="seen_by_has_time"),
    )

    def __repr__(self) -> str:
        return f"Homework(id={self.id}, student_id={self.student_id})"
