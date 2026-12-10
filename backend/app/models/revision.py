"""``revision_items`` (DATABASE-DESIGN §3.11): scheduled revision of a memorised portion.

Never deleted. A result (done, missed, cancelled) never goes back to ``pending``. Rescheduling
marks the item missed or cancelled and creates a new one linked by ``rescheduled_from_id``,
so the history is kept.
"""

import enum
import uuid
from datetime import date

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin
from app.models.progress import MUSHAF_PAGES, _pg_enum


class RevisionStatus(enum.StrEnum):
    PENDING = "pending"
    DONE = "done"
    MISSED = "missed"
    CANCELLED = "cancelled"


revision_status_enum = _pg_enum(RevisionStatus, "revision_status")


class RevisionItem(TimestampMixin, Base):
    __tablename__ = "revision_items"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"))
    subject_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("subjects.id", ondelete="RESTRICT")
    )
    surah_from: Mapped[int | None] = mapped_column(
        SmallInteger, ForeignKey("quran_surahs.id", ondelete="RESTRICT")
    )
    ayah_from: Mapped[int | None] = mapped_column(SmallInteger)
    surah_to: Mapped[int | None] = mapped_column(
        SmallInteger, ForeignKey("quran_surahs.id", ondelete="RESTRICT")
    )
    ayah_to: Mapped[int | None] = mapped_column(SmallInteger)
    page_from: Mapped[int | None] = mapped_column(SmallInteger)
    page_to: Mapped[int | None] = mapped_column(SmallInteger)
    book_lesson: Mapped[int | None] = mapped_column(SmallInteger)
    portion_text: Mapped[str | None] = mapped_column(String(300))
    scheduled_for: Mapped[date] = mapped_column(Date)
    status: Mapped[RevisionStatus] = mapped_column(
        revision_status_enum, server_default=RevisionStatus.PENDING.value
    )
    completed_on: Mapped[date | None] = mapped_column(Date)
    quality_rating: Mapped[int | None] = mapped_column(SmallInteger)
    remarks: Mapped[str | None] = mapped_column(String(2000))
    rescheduled_from_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("revision_items.id", ondelete="RESTRICT"), unique=True
    )
    recorded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))

    __table_args__ = (
        Index("ix_revision_items_student_scheduled", "student_id", "scheduled_for"),
        Index(
            "ix_revision_items_pending_scheduled",
            "scheduled_for",
            postgresql_where=text("status = 'pending'"),
        ),
        CheckConstraint(
            "(status = 'done') = (completed_on IS NOT NULL)", name="completed_on_matches_status"
        ),  # D14
        CheckConstraint(
            "quality_rating IS NULL OR (status = 'done' AND quality_rating BETWEEN 1 AND 5)",
            name="rating_only_when_done",
        ),
        CheckConstraint(
            "surah_from IS NOT NULL OR page_from IS NOT NULL OR book_lesson IS NOT NULL "
            "OR portion_text IS NOT NULL",
            name="portion_present",
        ),
        CheckConstraint(
            f"(page_from IS NULL OR page_from BETWEEN 1 AND {MUSHAF_PAGES}) AND "
            f"(page_to IS NULL OR (page_from IS NOT NULL AND page_to BETWEEN page_from "
            f"AND {MUSHAF_PAGES}))",
            name="page_range",
        ),
        CheckConstraint(
            "(ayah_from IS NULL OR (surah_from IS NOT NULL AND ayah_from > 0)) AND "
            "(ayah_to IS NULL OR (surah_to IS NOT NULL AND ayah_to > 0))",
            name="ayah_range",
        ),
        CheckConstraint(
            "surah_to IS NULL OR (surah_from IS NOT NULL AND surah_to >= surah_from)",
            name="surah_order",
        ),
        CheckConstraint("book_lesson IS NULL OR book_lesson > 0", name="book_lesson_positive"),
        CheckConstraint(
            "portion_text IS NULL OR length(btrim(portion_text)) > 0", name="portion_text_not_blank"
        ),
        CheckConstraint("rescheduled_from_id <> id", name="not_rescheduled_from_itself"),
    )

    def __repr__(self) -> str:  # no remarks in logs
        return f"RevisionItem(id={self.id}, student_id={self.student_id})"
