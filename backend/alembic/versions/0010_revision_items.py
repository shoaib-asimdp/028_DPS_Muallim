"""revision_items (MU-057: MU-032, MU-033).

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

revision_status = postgresql.ENUM(
    "pending", "done", "missed", "cancelled", name="revision_status", create_type=False
)


def _timestamp(name: str) -> sa.Column:  # type: ignore[type-arg]
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _fk(column: str, target: str) -> sa.ForeignKeyConstraint:
    table = target.split(".")[0]
    return sa.ForeignKeyConstraint(
        [column],
        [target],
        name=op.f(f"fk_revision_items_{column}_{table}"),
        ondelete="RESTRICT",
    )


def upgrade() -> None:
    revision_status.create(op.get_bind())
    op.create_table(
        "revision_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=True),
        sa.Column("surah_from", sa.SmallInteger(), nullable=True),
        sa.Column("ayah_from", sa.SmallInteger(), nullable=True),
        sa.Column("surah_to", sa.SmallInteger(), nullable=True),
        sa.Column("ayah_to", sa.SmallInteger(), nullable=True),
        sa.Column("page_from", sa.SmallInteger(), nullable=True),
        sa.Column("page_to", sa.SmallInteger(), nullable=True),
        sa.Column("book_lesson", sa.SmallInteger(), nullable=True),
        sa.Column("portion_text", sa.String(length=300), nullable=True),
        sa.Column("scheduled_for", sa.Date(), nullable=False),
        sa.Column("status", revision_status, server_default="pending", nullable=False),
        sa.Column("completed_on", sa.Date(), nullable=True),
        sa.Column("quality_rating", sa.SmallInteger(), nullable=True),
        sa.Column("remarks", sa.String(length=2000), nullable=True),
        sa.Column("rescheduled_from_id", sa.Uuid(), nullable=True),
        sa.Column("recorded_by", sa.Uuid(), nullable=False),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.CheckConstraint(
            "(status = 'done') = (completed_on IS NOT NULL)",
            name=op.f("ck_revision_items_completed_on_matches_status"),
        ),
        sa.CheckConstraint(
            "quality_rating IS NULL OR (status = 'done' AND quality_rating BETWEEN 1 AND 5)",
            name=op.f("ck_revision_items_rating_only_when_done"),
        ),
        sa.CheckConstraint(
            "surah_from IS NOT NULL OR page_from IS NOT NULL OR book_lesson IS NOT NULL "
            "OR portion_text IS NOT NULL",
            name=op.f("ck_revision_items_portion_present"),
        ),
        sa.CheckConstraint(
            "(page_from IS NULL OR page_from BETWEEN 1 AND 604) AND "
            "(page_to IS NULL OR (page_from IS NOT NULL AND page_to BETWEEN page_from AND 604))",
            name=op.f("ck_revision_items_page_range"),
        ),
        sa.CheckConstraint(
            "(ayah_from IS NULL OR (surah_from IS NOT NULL AND ayah_from > 0)) AND "
            "(ayah_to IS NULL OR (surah_to IS NOT NULL AND ayah_to > 0))",
            name=op.f("ck_revision_items_ayah_range"),
        ),
        sa.CheckConstraint(
            "surah_to IS NULL OR (surah_from IS NOT NULL AND surah_to >= surah_from)",
            name=op.f("ck_revision_items_surah_order"),
        ),
        sa.CheckConstraint(
            "book_lesson IS NULL OR book_lesson > 0",
            name=op.f("ck_revision_items_book_lesson_positive"),
        ),
        sa.CheckConstraint(
            "portion_text IS NULL OR length(btrim(portion_text)) > 0",
            name=op.f("ck_revision_items_portion_text_not_blank"),
        ),
        sa.CheckConstraint(
            "rescheduled_from_id <> id", name=op.f("ck_revision_items_not_rescheduled_from_itself")
        ),
        _fk("student_id", "students.id"),
        _fk("subject_id", "subjects.id"),
        _fk("surah_from", "quran_surahs.id"),
        _fk("surah_to", "quran_surahs.id"),
        _fk("rescheduled_from_id", "revision_items.id"),
        _fk("recorded_by", "users.id"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_revision_items")),
        sa.UniqueConstraint(
            "rescheduled_from_id", name=op.f("uq_revision_items_rescheduled_from_id")
        ),
    )
    op.create_index(
        "ix_revision_items_student_scheduled", "revision_items", ["student_id", "scheduled_for"]
    )
    op.create_index(
        "ix_revision_items_pending_scheduled",
        "revision_items",
        ["scheduled_for"],
        postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_index("ix_revision_items_pending_scheduled", table_name="revision_items")
    op.drop_index("ix_revision_items_student_scheduled", table_name="revision_items")
    op.drop_table("revision_items")
    revision_status.drop(op.get_bind())
