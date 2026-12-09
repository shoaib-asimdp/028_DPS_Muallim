"""students and parent_student_links (MU-051: MU-010, MU-011, MU-012).

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

student_status = postgresql.ENUM(
    "active", "paused", "left", name="student_status", create_type=False
)
guardian_relation = postgresql.ENUM(
    "father", "mother", "guardian", "other", name="guardian_relation", create_type=False
)


def upgrade() -> None:
    student_status.create(op.get_bind())
    guardian_relation.create(op.get_bind())
    op.create_table(
        "students",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("enrolled_on", sa.Date(), nullable=False),
        sa.Column("status", student_status, server_default="active", nullable=False),
        sa.Column("left_on", sa.Date(), nullable=True),
        sa.Column("muallim_notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "status <> 'left' OR left_on IS NOT NULL",
            name=op.f("ck_students_left_requires_left_on"),
        ),
        sa.CheckConstraint(
            "left_on IS NULL OR left_on >= enrolled_on",
            name=op.f("ck_students_left_after_enrolled"),
        ),
        sa.CheckConstraint(
            "length(btrim(full_name)) > 0", name=op.f("ck_students_full_name_not_blank")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_students_user_id_users"), ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_students")),
        sa.UniqueConstraint("user_id", name=op.f("uq_students_user_id")),
    )
    op.create_index("ix_students_status", "students", ["status"])
    op.create_table(
        "parent_student_links",
        sa.Column("parent_user_id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("relationship", guardian_relation, nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["parent_user_id"],
            ["users.id"],
            name=op.f("fk_parent_student_links_parent_user_id_users"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name=op.f("fk_parent_student_links_student_id_students"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint(
            "parent_user_id", "student_id", name=op.f("pk_parent_student_links")
        ),
    )
    op.create_index(
        op.f("ix_parent_student_links_student_id"), "parent_student_links", ["student_id"]
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_parent_student_links_student_id"), table_name="parent_student_links")
    op.drop_table("parent_student_links")
    op.drop_index("ix_students_status", table_name="students")
    op.drop_table("students")
    guardian_relation.drop(op.get_bind())
    student_status.drop(op.get_bind())
