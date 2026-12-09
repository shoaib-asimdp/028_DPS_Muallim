"""``mistakes`` and ``mistake_corrections`` (DATABASE-DESIGN §3.9, §3.10).

A mistake's ``status`` follows its latest correction check (by date), updated in the same
transaction as the check (V8). Checks are append-only; mistakes are voided, never deleted.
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
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin
from app.models.progress import MUSHAF_PAGES, _pg_enum


class MistakeCategory(enum.StrEnum):
    TAJWEED = "tajweed"
    MAKHARIJ = "makharij"
    HARAKAT = "harakat"
    MEMORIZATION = "memorization"
    FLUENCY = "fluency"
    GRAMMAR = "grammar"
    VOCABULARY = "vocabulary"
    WRITING = "writing"
    OTHER = "other"


class MistakeSeverity(enum.StrEnum):
    MINOR = "minor"
    MAJOR = "major"


class MistakeStatus(enum.StrEnum):
    OPEN = "open"
    IMPROVING = "improving"
    CORRECTED = "corrected"


class CorrectionResult(enum.StrEnum):
    NOT_CORRECTED = "not_corrected"
    IMPROVING = "improving"
    CORRECTED = "corrected"


mistake_category_enum = _pg_enum(MistakeCategory, "mistake_category")
mistake_severity_enum = _pg_enum(MistakeSeverity, "mistake_severity")
mistake_status_enum = _pg_enum(MistakeStatus, "mistake_status")
correction_result_enum = _pg_enum(CorrectionResult, "correction_result")


class Mistake(TimestampMixin, Base):
    __tablename__ = "mistakes"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"))
    subject_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("subjects.id", ondelete="RESTRICT")
    )
    progress_entry_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("progress_entries.id", ondelete="RESTRICT")
    )
    noticed_on: Mapped[date] = mapped_column(Date)
    category: Mapped[MistakeCategory] = mapped_column(mistake_category_enum)
    severity: Mapped[MistakeSeverity] = mapped_column(mistake_severity_enum)
    # Location (optional): the same portion columns as progress entries.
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
    description: Mapped[str] = mapped_column(String(2000))
    status: Mapped[MistakeStatus] = mapped_column(
        mistake_status_enum, server_default=MistakeStatus.OPEN.value
    )
    corrected_on: Mapped[date | None] = mapped_column(Date)
    recorded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    void_reason: Mapped[str | None] = mapped_column(String(300))

    __table_args__ = (
        Index("ix_mistakes_student_status", "student_id", "status"),
        Index("ix_mistakes_student_noticed", "student_id", text("noticed_on DESC")),
        CheckConstraint(
            "status <> 'corrected' OR corrected_on IS NOT NULL", name="corrected_on_set"
        ),  # D12
        CheckConstraint("(voided_at IS NULL) = (void_reason IS NULL)", name="void_reason_required"),
        CheckConstraint("length(btrim(description)) > 0", name="description_not_blank"),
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
    )

    def __repr__(self) -> str:  # no description in logs
        return f"Mistake(id={self.id}, student_id={self.student_id})"


class MistakeCorrection(Base):
    __tablename__ = "mistake_corrections"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    mistake_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mistakes.id", ondelete="RESTRICT"))
    checked_on: Mapped[date] = mapped_column(Date)
    result: Mapped[CorrectionResult] = mapped_column(correction_result_enum)
    remarks: Mapped[str | None] = mapped_column(String(2000))
    recorded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (Index("ix_mistake_corrections_mistake_checked", "mistake_id", "checked_on"),)

    def __repr__(self) -> str:
        return f"MistakeCorrection(id={self.id}, mistake_id={self.mistake_id})"
