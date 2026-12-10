"""books read in the app; a lesson's book (MU-070).

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

book_source = postgresql.ENUM("upload", "link", name="book_source", create_type=False)
OLD_PAGE_RANGE = (
    "(page_from IS NULL OR page_from BETWEEN 1 AND 604) AND "
    "(page_to IS NULL OR (page_from IS NOT NULL AND page_to BETWEEN page_from AND 604))"
)
_LIMIT = "CASE WHEN book_id IS NULL THEN 604 ELSE 2000 END"
NEW_PAGE_RANGE = (
    f"(page_from IS NULL OR page_from BETWEEN 1 AND {_LIMIT}) AND "
    f"(page_to IS NULL OR (page_from IS NOT NULL AND page_to BETWEEN page_from AND {_LIMIT}))"
)


def upgrade() -> None:
    book_source.create(op.get_bind())
    op.create_table(
        "books",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("subject_id", sa.Uuid(), nullable=True),
        sa.Column("source", book_source, nullable=False),
        sa.Column("source_url", sa.String(length=1000), nullable=True),
        sa.Column("page_count", sa.SmallInteger(), nullable=False),
        sa.Column("page_sizes", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("added_by", sa.Uuid(), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("length(btrim(title)) > 0", name=op.f("ck_books_title_not_blank")),
        sa.CheckConstraint("page_count BETWEEN 1 AND 2000", name=op.f("ck_books_page_count_range")),
        sa.CheckConstraint(
            f"size_bytes BETWEEN 1 AND {30 * 1024 * 1024}", name=op.f("ck_books_size_range")
        ),
        sa.CheckConstraint(
            "(source = 'link') = (source_url IS NOT NULL)", name=op.f("ck_books_link_has_url")
        ),
        sa.ForeignKeyConstraint(
            ["subject_id"],
            ["subjects.id"],
            name=op.f("fk_books_subject_id_subjects"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["added_by"], ["users.id"], name=op.f("fk_books_added_by_users"), ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_books")),
    )
    op.create_table(
        "book_files",
        sa.Column("book_id", sa.Uuid(), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.ForeignKeyConstraint(
            ["book_id"],
            ["books.id"],
            name=op.f("fk_book_files_book_id_books"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("book_id", name=op.f("pk_book_files")),
    )
    op.add_column("progress_entries", sa.Column("book_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_progress_entries_book_id_books"),
        "progress_entries",
        "books",
        ["book_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.drop_constraint(op.f("ck_progress_entries_page_range"), "progress_entries", type_="check")
    op.create_check_constraint(
        op.f("ck_progress_entries_page_range"), "progress_entries", NEW_PAGE_RANGE
    )
    op.create_check_constraint(
        op.f("ck_progress_entries_book_has_pages"),
        "progress_entries",
        "book_id IS NULL OR page_from IS NOT NULL",
    )


def downgrade() -> None:
    # Lessons lose their book. A lesson with book pages above 604 fails the old rule and
    # stops the downgrade, rather than losing its pages.
    op.drop_constraint(
        op.f("ck_progress_entries_book_has_pages"), "progress_entries", type_="check"
    )
    op.drop_constraint(op.f("ck_progress_entries_page_range"), "progress_entries", type_="check")
    op.drop_constraint(
        op.f("fk_progress_entries_book_id_books"), "progress_entries", type_="foreignkey"
    )
    op.drop_column("progress_entries", "book_id")
    op.create_check_constraint(
        op.f("ck_progress_entries_page_range"), "progress_entries", OLD_PAGE_RANGE
    )
    op.drop_table("book_files")
    op.drop_table("books")
    book_source.drop(op.get_bind())
