"""attendance_records (MU-054: MU-023). One session per student per day.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-09
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

attendance_status = postgresql.ENUM(
    "present", "absent", "late", "excused", name="attendance_status", create_type=False
)


def upgrade() -> None:
    attendance_status.create(op.get_bind())
    op.create_table(
        "attendance_records",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("attendance_date", sa.Date(), nullable=False),
        sa.Column("status", attendance_status, nullable=False),
        sa.Column("remarks", sa.String(length=300), nullable=True),
        sa.Column("recorded_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name=op.f("fk_attendance_records_student_id_students"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["recorded_by"],
            ["users.id"],
            name=op.f("fk_attendance_records_recorded_by_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_attendance_records")),
        sa.UniqueConstraint(
            "student_id",
            "attendance_date",
            name=op.f("uq_attendance_records_student_id_attendance_date"),
        ),
    )
    op.create_index(
        "ix_attendance_records_attendance_date", "attendance_records", ["attendance_date"]
    )


def downgrade() -> None:
    op.drop_index("ix_attendance_records_attendance_date", table_name="attendance_records")
    op.drop_table("attendance_records")
    attendance_status.drop(op.get_bind())
