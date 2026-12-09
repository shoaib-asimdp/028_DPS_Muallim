"""progress_entries (MU-053: MU-020, MU-022).

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

lesson_type = postgresql.ENUM(
    "sabaq", "sabqi", "manzil", "general", name="lesson_type", create_type=False
)
lesson_outcome = postgresql.ENUM(
    "completed", "partial", "repeat", name="lesson_outcome", create_type=False
)


def _fk(column: str, table: str) -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(
        [column],
        [f"{table}.id"],
        name=op.f(f"fk_progress_entries_{column}_{table}"),
        ondelete="RESTRICT",
    )


def upgrade() -> None:
    lesson_type.create(op.get_bind())
    lesson_outcome.create(op.get_bind())
    op.create_table(
        "progress_entries",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=False),
        sa.Column("entry_date", sa.Date(), nullable=False),
        sa.Column("lesson_type", lesson_type, nullable=False),
        sa.Column("surah_from", sa.SmallInteger(), nullable=True),
        sa.Column("ayah_from", sa.SmallInteger(), nullable=True),
        sa.Column("surah_to", sa.SmallInteger(), nullable=True),
        sa.Column("ayah_to", sa.SmallInteger(), nullable=True),
        sa.Column("page_from", sa.SmallInteger(), nullable=True),
        sa.Column("page_to", sa.SmallInteger(), nullable=True),
        sa.Column("book_lesson", sa.SmallInteger(), nullable=True),
        sa.Column("portion_text", sa.String(length=300), nullable=True),
        sa.Column("quality_rating", sa.SmallInteger(), nullable=True),
        sa.Column("outcome", lesson_outcome, nullable=False),
        sa.Column("remarks", sa.String(length=2000), nullable=True),
        sa.Column("recorded_by", sa.Uuid(), nullable=False),
        sa.Column("voided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("void_reason", sa.String(length=300), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "quality_rating IS NULL OR quality_rating BETWEEN 1 AND 5",
            name=op.f("ck_progress_entries_rating_range"),
        ),
        sa.CheckConstraint(
            "(voided_at IS NULL) = (void_reason IS NULL)",
            name=op.f("ck_progress_entries_void_reason_required"),
        ),
        sa.CheckConstraint(
            "surah_from IS NOT NULL OR page_from IS NOT NULL OR book_lesson IS NOT NULL "
            "OR portion_text IS NOT NULL",
            name=op.f("ck_progress_entries_portion_present"),
        ),
        sa.CheckConstraint(
            "(page_from IS NULL OR page_from BETWEEN 1 AND 604) AND "
            "(page_to IS NULL OR (page_from IS NOT NULL AND page_to BETWEEN page_from AND 604))",
            name=op.f("ck_progress_entries_page_range"),
        ),
        sa.CheckConstraint(
            "(ayah_from IS NULL OR (surah_from IS NOT NULL AND ayah_from > 0)) AND "
            "(ayah_to IS NULL OR (surah_to IS NOT NULL AND ayah_to > 0))",
            name=op.f("ck_progress_entries_ayah_range"),
        ),
        sa.CheckConstraint(
            "surah_to IS NULL OR (surah_from IS NOT NULL AND surah_to >= surah_from)",
            name=op.f("ck_progress_entries_surah_order"),
        ),
        sa.CheckConstraint(
            "book_lesson IS NULL OR book_lesson > 0",
            name=op.f("ck_progress_entries_book_lesson_positive"),
        ),
        sa.CheckConstraint(
            "portion_text IS NULL OR length(btrim(portion_text)) > 0",
            name=op.f("ck_progress_entries_portion_text_not_blank"),
        ),
        _fk("student_id", "students"),
        _fk("subject_id", "subjects"),
        _fk("surah_from", "quran_surahs"),
        _fk("surah_to", "quran_surahs"),
        _fk("recorded_by", "users"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_progress_entries")),
    )
    op.create_index(
        "ix_progress_entries_student_date",
        "progress_entries",
        ["student_id", sa.text("entry_date DESC")],
    )
    op.create_index(
        "ix_progress_entries_student_subject_date",
        "progress_entries",
        ["student_id", "subject_id", sa.text("entry_date DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_progress_entries_student_subject_date", table_name="progress_entries")
    op.drop_index("ix_progress_entries_student_date", table_name="progress_entries")
    op.drop_table("progress_entries")
    lesson_outcome.drop(op.get_bind())
    lesson_type.drop(op.get_bind())
