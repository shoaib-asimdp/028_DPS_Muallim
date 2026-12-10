"""homework seen by a parent; push devices (MU-065).

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("homework", sa.Column("seen_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("homework", sa.Column("seen_by", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_homework_seen_by_users"),
        "homework",
        "users",
        ["seen_by"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_check_constraint(
        op.f("ck_homework_seen_by_has_time"),
        "homework",
        "seen_by IS NULL OR seen_at IS NOT NULL",
    )
    op.create_table(
        "push_devices",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("token", sa.String(length=200), nullable=False),
        sa.Column("platform", sa.String(length=10), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("clock_timestamp()"),
            nullable=False,
        ),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("clock_timestamp()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "platform IN ('ios', 'android')", name=op.f("ck_push_devices_platform_known")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_push_devices_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_push_devices")),
        sa.UniqueConstraint("token", name=op.f("uq_push_devices_token")),
    )
    op.create_index("ix_push_devices_user_id", "push_devices", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_push_devices_user_id", table_name="push_devices")
    op.drop_table("push_devices")
    op.drop_constraint(op.f("ck_homework_seen_by_has_time"), "homework", type_="check")
    op.drop_constraint(op.f("fk_homework_seen_by_users"), "homework", type_="foreignkey")
    op.drop_column("homework", "seen_by")
    op.drop_column("homework", "seen_at")
