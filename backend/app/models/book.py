"""``books`` and ``book_files`` (MU-070): books read in the app, such as the Qaida.

The PDF itself lives in ``book_files`` (one row per book, kept apart so that listing books
never loads it), inside the database, so the encrypted nightly backup includes it. Page
images are made from it on demand and cached outside the database.
"""

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    SmallInteger,
    String,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import TimestampMixin
from app.models.progress import _pg_enum

BOOK_MAX_PAGES = 2000
BOOK_MAX_BYTES = 30 * 1024 * 1024


class BookSource(enum.StrEnum):
    UPLOAD = "upload"
    LINK = "link"


book_source_enum = _pg_enum(BookSource, "book_source")


class Book(TimestampMixin, Base):
    __tablename__ = "books"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(200))
    subject_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("subjects.id", ondelete="RESTRICT")
    )
    source: Mapped[BookSource] = mapped_column(book_source_enum)
    # Where a linked book was downloaded from (a copy is kept; the link is not used again).
    source_url: Mapped[str | None] = mapped_column(String(1000))
    page_count: Mapped[int] = mapped_column(SmallInteger)
    # Each page's [width, height] in PDF points, so the app can lay pages out before loading.
    page_sizes: Mapped[list[list[float]]] = mapped_column(JSONB)
    size_bytes: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    added_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        CheckConstraint("length(btrim(title)) > 0", name="title_not_blank"),
        CheckConstraint(f"page_count BETWEEN 1 AND {BOOK_MAX_PAGES}", name="page_count_range"),
        CheckConstraint(f"size_bytes BETWEEN 1 AND {BOOK_MAX_BYTES}", name="size_range"),
        CheckConstraint("(source = 'link') = (source_url IS NOT NULL)", name="link_has_url"),
    )

    def __repr__(self) -> str:
        return f"Book(id={self.id}, pages={self.page_count})"


class BookFile(Base):
    __tablename__ = "book_files"

    book_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("books.id", ondelete="CASCADE"), primary_key=True
    )
    data: Mapped[bytes] = mapped_column(LargeBinary)

    def __repr__(self) -> str:
        return f"BookFile(book_id={self.book_id})"
