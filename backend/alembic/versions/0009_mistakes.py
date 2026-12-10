"""mistakes + mistake_corrections (MU-056: MU-030, MU-031).

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _enum(name: str, *values: str) -> postgresql.ENUM:
    return postgresql.ENUM(*values, name=name, create_type=False)


mistake_category = _enum(
    "mistake_category",
    "tajweed",
    "makharij",
    "harakat",
    "memorization",
    "fluency",
    "grammar",
    "vocabulary",
    "writing",
    "other",
)
mistake_severity = _enum("mistake_severity", "minor", "major")
mistake_status = _enum("mistake_status", "open", "improving", "corrected")
correction_result = _enum("correction_result", "not_corrected", "improving", "corrected")
ENUMS = (mistake_category, mistake_severity, mistake_status, correction_result)


def _timestamp(name: str) -> sa.Column:  # type: ignore[type-arg]
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def upgrade() -> None:
    for enum in ENUMS:
        enum.create(op.get_bind())
    op.create_table(
        "mistakes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=True),
        sa.Column("progress_entry_id", sa.Uuid(), nullable=True),
        sa.Column("noticed_on", sa.Date(), nullable=False),
        sa.Column("category", mistake_category, nullable=False),
        sa.Column("severity", mistake_severity, nullable=False),
        sa.Column("surah_from", sa.SmallInteger(), nullable=True),
        sa.Column("ayah_from", sa.SmallInteger(), nullable=True),
        sa.Column("surah_to", sa.SmallInteger(), nullable=True),
        sa.Column("ayah_to", sa.SmallInteger(), nullable=True),
        sa.Column("page_from", sa.SmallInteger(), nullable=True),
        sa.Column("page_to", sa.SmallInteger(), nullable=True),
        sa.Column("book_lesson", sa.SmallInteger(), nullable=True),
        sa.Column("portion_text", sa.String(length=300), nullable=True),
        sa.Column("description", sa.String(length=2000), nullable=False),
        sa.Column("status", mistake_status, server_default="open", nullable=False),
        sa.Column("corrected_on", sa.Date(), nullable=True),
        sa.Column("recorded_by", sa.Uuid(), nullable=False),
        sa.Column("voided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("void_reason", sa.String(length=300), nullable=True),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.CheckConstraint(
            "status <> 'corrected' OR corrected_on IS NOT NULL",
            name=op.f("ck_mistakes_corrected_on_set"),
        ),
        sa.CheckConstraint(
            "(voided_at IS NULL) = (void_reason IS NULL)",
            name=op.f("ck_mistakes_void_reason_required"),
        ),
        sa.CheckConstraint(
            "length(btrim(description)) > 0", name=op.f("ck_mistakes_description_not_blank")
        ),
        sa.CheckConstraint(
            "(page_from IS NULL OR page_from BETWEEN 1 AND 604) AND "
            "(page_to IS NULL OR (page_from IS NOT NULL AND page_to BETWEEN page_from AND 604))",
            name=op.f("ck_mistakes_page_range"),
        ),
        sa.CheckConstraint(
            "(ayah_from IS NULL OR (surah_from IS NOT NULL AND ayah_from > 0)) AND "
            "(ayah_to IS NULL OR (surah_to IS NOT NULL AND ayah_to > 0))",
            name=op.f("ck_mistakes_ayah_range"),
        ),
        sa.CheckConstraint(
            "surah_to IS NULL OR (surah_from IS NOT NULL AND surah_to >= surah_from)",
            name=op.f("ck_mistakes_surah_order"),
        ),
        sa.CheckConstraint(
            "book_lesson IS NULL OR book_lesson > 0", name=op.f("ck_mistakes_book_lesson_positive")
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name=op.f("fk_mistakes_student_id_students"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_mistakes_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["progress_entry_id"],
            ["progress_entries.id"],
            name=op.f("fk_mistakes_progress_entry_id_progress_entries"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["surah_from"],
            ["quran_surahs.id"],
            name=op.f("fk_mistakes_surah_from_quran_surahs"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["surah_to"],
            ["quran_surahs.id"],
            name=op.f("fk_mistakes_surah_to_quran_surahs"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["recorded_by"],
            ["users.id"],
            name=op.f("fk_mistakes_recorded_by_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_mistakes")),
    )
    op.create_index("ix_mistakes_student_status", "mistakes", ["student_id", "status"])
    op.create_index(
        "ix_mistakes_student_noticed", "mistakes", ["student_id", sa.text("noticed_on DESC")]
    )
    op.create_table(
        "mistake_corrections",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("mistake_id", sa.Uuid(), nullable=False),
        sa.Column("checked_on", sa.Date(), nullable=False),
        sa.Column("result", correction_result, nullable=False),
        sa.Column("remarks", sa.String(length=2000), nullable=True),
        sa.Column("recorded_by", sa.Uuid(), nullable=False),
        _timestamp("created_at"),
        sa.ForeignKeyConstraint(
            ["mistake_id"],
            ["mistakes.id"],
            name=op.f("fk_mistake_corrections_mistake_id_mistakes"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["recorded_by"],
            ["users.id"],
            name=op.f("fk_mistake_corrections_recorded_by_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_mistake_corrections")),
    )
    op.create_index(
        "ix_mistake_corrections_mistake_checked",
        "mistake_corrections",
        ["mistake_id", "checked_on"],
    )


def downgrade() -> None:
    op.drop_index("ix_mistake_corrections_mistake_checked", table_name="mistake_corrections")
    op.drop_table("mistake_corrections")
    op.drop_index("ix_mistakes_student_noticed", table_name="mistakes")
    op.drop_index("ix_mistakes_student_status", table_name="mistakes")
    op.drop_table("mistakes")
    for enum in reversed(ENUMS):
        enum.drop(op.get_bind())
