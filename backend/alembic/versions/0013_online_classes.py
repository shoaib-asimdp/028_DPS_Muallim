"""online classes: meeting rooms and invitations (MU-069).

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

meeting_provider = postgresql.ENUM(
    "zoom", "google_meet", name="meeting_provider", create_type=False
)
OLD_NOTIFICATION_TYPES = (
    "homework_assigned",
    "homework_reviewed",
    "progress_recorded",
    "mistake_recorded",
    "mistake_corrected",
    "absence_recorded",
    "revision_due",
    "general",
)


def upgrade() -> None:
    op.execute("ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'meeting_invitation'")
    meeting_provider.create(op.get_bind())
    op.create_table(
        "meeting_rooms",
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("provider", meeting_provider, nullable=False),
        sa.Column("join_url", sa.String(length=500), nullable=False),
        sa.Column("meeting_key", sa.String(length=120), nullable=False),
        sa.Column("set_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "join_url LIKE 'https://%'", name=op.f("ck_meeting_rooms_join_url_https")
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name=op.f("fk_meeting_rooms_student_id_students"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["set_by"],
            ["users.id"],
            name=op.f("fk_meeting_rooms_set_by_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("student_id", name=op.f("pk_meeting_rooms")),
        sa.UniqueConstraint("meeting_key", name=op.f("uq_meeting_rooms_meeting_key")),
    )
    op.create_table(
        "meeting_invitations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("provider", meeting_provider, nullable=False),
        sa.Column("join_url", sa.String(length=500), nullable=False),
        sa.Column("sent_by", sa.Uuid(), nullable=False),
        sa.Column(
            "sent_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("clock_timestamp()"),
            nullable=False,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("joined_by", sa.Uuid(), nullable=True),
        sa.CheckConstraint(
            "expires_at > sent_at", name=op.f("ck_meeting_invitations_expires_after_sent")
        ),
        sa.CheckConstraint(
            "joined_by IS NULL OR joined_at IS NOT NULL",
            name=op.f("ck_meeting_invitations_joined_by_has_time"),
        ),
        sa.ForeignKeyConstraint(
            ["student_id"],
            ["students.id"],
            name=op.f("fk_meeting_invitations_student_id_students"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["sent_by"],
            ["users.id"],
            name=op.f("fk_meeting_invitations_sent_by_users"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["joined_by"],
            ["users.id"],
            name=op.f("fk_meeting_invitations_joined_by_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_meeting_invitations")),
    )
    op.create_index(
        "uq_meeting_invitations_one_open",
        "meeting_invitations",
        ["student_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    op.create_index(
        "ix_meeting_invitations_student_sent",
        "meeting_invitations",
        ["student_id", sa.text("sent_at DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_meeting_invitations_student_sent", table_name="meeting_invitations")
    op.drop_index("uq_meeting_invitations_one_open", table_name="meeting_invitations")
    op.drop_table("meeting_invitations")
    op.drop_table("meeting_rooms")
    meeting_provider.drop(op.get_bind())
    # Postgres cannot drop an enum value: rebuild the type without it.
    op.execute("DELETE FROM notifications WHERE type = 'meeting_invitation'")
    op.execute("ALTER TYPE notification_type RENAME TO notification_type_old")
    values = ", ".join(f"'{value}'" for value in OLD_NOTIFICATION_TYPES)
    op.execute(f"CREATE TYPE notification_type AS ENUM ({values})")
    op.execute(
        "ALTER TABLE notifications ALTER COLUMN type TYPE notification_type "
        "USING type::text::notification_type"
    )
    op.execute("DROP TYPE notification_type_old")
