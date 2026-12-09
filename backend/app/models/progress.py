"""``progress_entries``: the official learning record (DATABASE-DESIGN §3.6, §3.7).

Entries are never deleted. A wrong entry is voided with a reason; voided entries stay in
the table, hidden from parents and students. Edits and voids are audited.
"""

import enum
import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin

MUSHAF_PAGES = 604  # Madani mushaf


class LessonType(enum.StrEnum):
    SABAQ = "sabaq"  # new lesson
    SABQI = "sabqi"  # recent lessons
    MANZIL = "manzil"  # older revision
    GENERAL = "general"


class LessonOutcome(enum.StrEnum):
    COMPLETED = "completed"
    PARTIAL = "partial"
    REPEAT = "repeat"


def _pg_enum(enum_class: type[enum.StrEnum], name: str) -> Enum:
    return Enum(
        enum_class,
        name=name,
        values_callable=lambda values: [value.value for value in values],
        validate_strings=True,
    )


lesson_type_enum = _pg_enum(LessonType, "lesson_type")
lesson_outcome_enum = _pg_enum(LessonOutcome, "lesson_outcome")


class ProgressEntry(TimestampMixin, Base):
    __tablename__ = "progress_entries"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"))
    subject_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("subjects.id", ondelete="RESTRICT"))
    entry_date: Mapped[date] = mapped_column(Date)
    lesson_type: Mapped[LessonType] = mapped_column(lesson_type_enum)
    # Portion (§3.6): an ayah range, a page range, a textbook lesson and/or free text.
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
    quality_rating: Mapped[int | None] = mapped_column(SmallInteger)
    outcome: Mapped[LessonOutcome] = mapped_column(lesson_outcome_enum)
    remarks: Mapped[str | None] = mapped_column(String(2000))  # seen by parent and student
    recorded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    void_reason: Mapped[str | None] = mapped_column(String(300))

    __table_args__ = (
        Index("ix_progress_entries_student_date", "student_id", text("entry_date DESC")),
        Index(
            "ix_progress_entries_student_subject_date",
            "student_id",
            "subject_id",
            text("entry_date DESC"),
        ),
        CheckConstraint(
            "quality_rating IS NULL OR quality_rating BETWEEN 1 AND 5", name="rating_range"
        ),
        CheckConstraint("(voided_at IS NULL) = (void_reason IS NULL)", name="void_reason_required"),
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
    )

    def __repr__(self) -> str:  # no remarks in logs
        return f"ProgressEntry(id={self.id}, student_id={self.student_id})"
