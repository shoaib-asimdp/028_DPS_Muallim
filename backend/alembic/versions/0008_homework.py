"""homework (MU-055: MU-028, MU-029).

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

homework_status = postgresql.ENUM(
    "assigned", "completed", "incomplete", "excused", name="homework_status", create_type=False
)


def upgrade() -> None:
    homework_status.create(op.get_bind())
    op.create_table(
        "homework",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("instructions", sa.String(length=2000), nullable=True),
        sa.Column("assigned_on", sa.Date(), nullable=False),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.Column("status", homework_status, server_default="assigned", nullable=False),
        sa.Column("reviewed_on", sa.Date(), nullable=True),
        sa.Column("quality_rating", sa.SmallInteger(), nullable=True),
        sa.Column("review_remarks", sa.String(length=2000), nullable=True),
        sa.Column("recorded_by", sa.Uuid(), nullable=False),
        sa.Column("voided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("void_reason", sa.String(length=300), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("due_on >= assigned_on", name=op.f("ck_homework_due_after_assigned")),
        sa.CheckConstraint(
            "status = 'assigned' OR reviewed_on IS NOT NULL",
            name=op.f("ck_homework_reviewed_on_set"),
        ),
        sa.CheckConstraint(
            "quality_rating IS NULL OR quality_rating BETWEEN 1 AND 5",
            name=op.f("ck_homework_rating_range"),
        ),
        sa.CheckConstraint(
            "(voided_at IS NULL) = (void_reason IS NULL)",
            name=op.f("ck_homework_void_reason_required"),
        ),
        sa.CheckConstraint("length(btrim(title)) > 0", name=op.f("ck_homework_title_not_blank")),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name=op.f("fk_homework_student_id_students"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_homework_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["recorded_by"],
            ["users.id"],
            name=op.f("fk_homework_recorded_by_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_homework")),
    )
    op.create_index("ix_homework_student_due", "homework", ["student_id", "due_on"])
    op.create_index(
        "ix_homework_open_due",
        "homework",
        ["due_on"],
        postgresql_where=sa.text("status = 'assigned' AND voided_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_homework_open_due", table_name="homework")
    op.drop_index("ix_homework_student_due", table_name="homework")
    op.drop_table("homework")
    homework_status.drop(op.get_bind())
