"""Books read in the app (MU-070): add (PDF or link), list, edit, archive, page images.
Never commits.

The PDF is kept in ``book_files``; page images are rendered from a cached copy of it on
disk, on first request, and cached too. Page addresses carry a signed token scoped to one
book that expires, so the phone loads images without its account token.
"""

import base64
import hashlib
import hmac
import io
import os
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pypdfium2 as pdfium  # type: ignore[import-untyped]
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Book, BookFile, BookSource, Subject, User, UserRole
from app.models.book import BOOK_MAX_BYTES, BOOK_MAX_PAGES
from app.services.audit import record_audit

PAGE_WIDTHS = (480, 720, 1080, 1440)
PAGE_TOKEN_SECONDS = 6 * 60 * 60
JPEG_QUALITY = 80
# pdfium is not thread-safe: one render at a time.
_RENDER_LOCK = threading.Lock()


class BookRuleError(Exception):
    """``problems`` lists (field, issue) pairs."""

    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(issue for _, issue in problems))
        self.problems = problems


class BookNotFoundError(Exception):
    pass


class PageTokenError(Exception):
    pass


@dataclass(frozen=True)
class PdfFacts:
    page_count: int
    page_sizes: list[list[float]]


# --- the PDF -------------------------------------------------------------------------------


def inspect_pdf(data: bytes, field: str = "file") -> PdfFacts:
    """Check ``data`` is a readable PDF within the limits; its pages and their sizes."""
    if not data:
        raise BookRuleError([(field, "The file is empty.")])
    if len(data) > BOOK_MAX_BYTES:
        raise BookRuleError([(field, "The PDF is larger than 30 MB.")])
    if not data.lstrip()[:5] == b"%PDF-":
        raise BookRuleError([(field, "This is not a PDF.")])
    with _RENDER_LOCK:
        try:
            document = pdfium.PdfDocument(data)
        except pdfium.PdfiumError:
            raise BookRuleError(
                [(field, "The PDF could not be read (it may be damaged or password protected).")]
            ) from None
        try:
            count = len(document)
            if count < 1:
                raise BookRuleError([(field, "The PDF has no pages.")])
            if count > BOOK_MAX_PAGES:
                raise BookRuleError([(field, f"The PDF has more than {BOOK_MAX_PAGES} pages.")])
            sizes = []
            for index in range(count):
                width, height = document[index].get_size()
                sizes.append([round(width, 1), round(height, 1)])
        finally:
            document.close()
    return PdfFacts(page_count=count, page_sizes=sizes)


# --- books ---------------------------------------------------------------------------------


def _check_subject(db: Session, subject_id: uuid.UUID | None) -> None:
    if subject_id is None:
        return
    subject = db.get(Subject, subject_id)
    if subject is None or not subject.is_active:
        raise BookRuleError([("subject_id", "Choose an active subject.")])


def _audit_values(book: Book) -> dict[str, Any]:
    return {
        "title": book.title,
        "subject_id": str(book.subject_id) if book.subject_id else None,
        "archived": book.archived_at is not None,
    }


def add(
    db: Session,
    actor: User,
    *,
    title: str,
    subject_id: uuid.UUID | None,
    data: bytes,
    source_url: str | None = None,
) -> Book:
    """A new book from PDF bytes (uploaded, or downloaded from ``source_url``)."""
    title = " ".join(title.split())
    if not title:
        raise BookRuleError([("title", "Give the book a title.")])
    _check_subject(db, subject_id)
    facts = inspect_pdf(data, "url" if source_url else "file")
    book = Book(
        title=title[:200],
        subject_id=subject_id,
        source=BookSource.LINK if source_url else BookSource.UPLOAD,
        source_url=source_url,
        page_count=facts.page_count,
        page_sizes=facts.page_sizes,
        size_bytes=len(data),
        sha256=hashlib.sha256(data).hexdigest(),
        added_by=actor.id,
    )
    db.add(book)
    db.flush()
    db.add(BookFile(book_id=book.id, data=data))
    record_audit(
        db,
        actor_user_id=actor.id,
        action="create",
        entity_type="book",
        entity_id=book.id,
        changes={
            "after": {
                **_audit_values(book),
                "source": book.source.value,
                "pages": book.page_count,
            }
        },
    )
    db.flush()
    db.refresh(book)
    return book


def get(db: Session, book_id: uuid.UUID) -> Book:
    book = db.get(Book, book_id)
    if book is None:
        raise BookNotFoundError
    return book


def list_books(
    db: Session, user: User, *, include_archived: bool = False, subject_id: uuid.UUID | None = None
) -> list[Book]:
    """By title. Archived books only for the Muallim, on request."""
    query = select(Book).order_by(Book.title, Book.created_at)
    if not (include_archived and user.role is UserRole.MUALLIM):
        query = query.where(Book.archived_at.is_(None))
    if subject_id is not None:
        query = query.where(Book.subject_id == subject_id)
    return list(db.scalars(query))


def update(db: Session, actor: User, book: Book, changes: dict[str, Any]) -> Book:
    before = _audit_values(book)
    if "title" in changes:
        title = " ".join((changes["title"] or "").split())
        if not title:
            raise BookRuleError([("title", "Give the book a title.")])
        book.title = title[:200]
    if "subject_id" in changes and changes["subject_id"] != book.subject_id:
        _check_subject(db, changes["subject_id"])
        book.subject_id = changes["subject_id"]
    if "archived" in changes and changes["archived"] is not None:
        archived = bool(changes["archived"])
        if archived and book.archived_at is None:
            book.archived_at = datetime.now(UTC)
        elif not archived:
            book.archived_at = None
    after = _audit_values(book)
    if after != before:
        record_audit(
            db,
            actor_user_id=actor.id,
            action="update",
            entity_type="book",
            entity_id=book.id,
            changes={"before": before, "after": after},
        )
    db.flush()
    db.refresh(book)
    return book


# --- page addresses ------------------------------------------------------------------------


def _signature(key: str, book_id: uuid.UUID, expires: int) -> str:
    digest = hmac.new(
        f"muallim-book-pages:{key}".encode(), f"{book_id}.{expires}".encode(), hashlib.sha256
    ).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def page_token(key: str, book_id: uuid.UUID, *, now: float | None = None) -> tuple[str, int]:
    """A token for this book's pages and when it expires (Unix seconds)."""
    expires = int(now if now is not None else time.time()) + PAGE_TOKEN_SECONDS
    return f"{expires}.{_signature(key, book_id, expires)}", expires


def check_page_token(key: str, book_id: uuid.UUID, token: str, *, now: float | None = None) -> None:
    expires_text, _, signature = token.partition(".")
    if not expires_text.isdigit() or not signature:
        raise PageTokenError
    expires = int(expires_text)
    if expires < (now if now is not None else time.time()):
        raise PageTokenError
    if not hmac.compare_digest(signature, _signature(key, book_id, expires)):
        raise PageTokenError


# --- page images ---------------------------------------------------------------------------


def _write_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(f".{path.name}.{os.getpid()}.{threading.get_ident()}")
    partial.write_bytes(data)
    partial.replace(path)


def _cached_pdf(db: Session, book: Book, cache: Path) -> Path:
    path = cache / f"{book.id}-{book.sha256}.pdf"
    if not path.exists():
        data = db.scalar(select(BookFile.data).where(BookFile.book_id == book.id))
        if data is None:  # pragma: no cover - every book has its file
            raise BookNotFoundError
        _write_atomic(path, data)
    return path


def nearest_width(width: int) -> int:
    """The smallest offered width at least ``width`` (the largest if none)."""
    return next((w for w in PAGE_WIDTHS if w >= width), PAGE_WIDTHS[-1])


def page_image(db: Session, book: Book, page: int, width: int, cache_dir: str) -> bytes:
    """Page ``page`` (from 1) as a JPEG ``width`` pixels wide, cached."""
    if not 1 <= page <= book.page_count:
        raise BookNotFoundError
    cache = Path(cache_dir)
    width = nearest_width(width)
    path = cache / f"{book.id}-{book.sha256}" / f"w{width}" / f"{page}.jpg"
    if path.exists():
        return path.read_bytes()
    pdf_path = _cached_pdf(db, book, cache)
    with _RENDER_LOCK:
        document = pdfium.PdfDocument(str(pdf_path))
        try:
            pdf_page = document[page - 1]
            scale = width / max(pdf_page.get_width(), 1.0)
            image = pdf_page.render(scale=scale).to_pil().convert("RGB")
        finally:
            document.close()
    out = io.BytesIO()
    image.save(out, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    data = out.getvalue()
    _write_atomic(path, data)
    return data
