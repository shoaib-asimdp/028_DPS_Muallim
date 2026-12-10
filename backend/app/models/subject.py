"""``subjects`` and the ``quran_surahs`` reference table (DATABASE-DESIGN §3.4, §3.5)."""

import enum
import uuid

from sqlalchemy import Boolean, CheckConstraint, Enum, Index, SmallInteger, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class SubjectKind(enum.StrEnum):
    QAIDA = "qaida"
    NAZRA = "nazra"
    HIFZ = "hifz"
    TAJWEED = "tajweed"
    DUA = "dua"
    ARABIC = "arabic"
    OTHER = "other"


subject_kind_enum = Enum(
    SubjectKind,
    name="subject_kind",
    values_callable=lambda values: [value.value for value in values],
    validate_strings=True,
)


class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(80))
    kind: Mapped[SubjectKind] = mapped_column(subject_kind_enum)
    sort_order: Mapped[int] = mapped_column(SmallInteger, server_default=text("0"))
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))

    __table_args__ = (
        Index("uq_subjects_name_lower", func.lower(name), unique=True),
        CheckConstraint("length(btrim(name)) > 0", name="name_not_blank"),
    )


class QuranSurah(Base):
    """Read-only reference data seeded by migration 0005."""

    __tablename__ = "quran_surahs"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, autoincrement=False)
    name_en: Mapped[str] = mapped_column(String(40))
    name_ar: Mapped[str] = mapped_column(String(40))
    ayah_count: Mapped[int] = mapped_column(SmallInteger)

    __table_args__ = (
        CheckConstraint("id BETWEEN 1 AND 114", name="id_range"),
        CheckConstraint("ayah_count > 0", name="ayah_count_positive"),
    )
