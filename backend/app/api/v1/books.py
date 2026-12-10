"""Books (MU-070): ``/books``. The Muallim adds (PDF upload or link), edits and archives;
everyone signed in reads them (they are teaching material, not personal data).

Page images are served at ``/books/{book_id}/pages/{page}`` with a signed ``t`` token from
``GET /books/{book_id}`` instead of the account token, so the phone can load them as
plain images.
"""

import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, File, Form, Query, Response, UploadFile, status

from app.api.deps import ActiveUserDep, AppSettings, DbSession, MuallimDep
from app.core.errors import AppError
from app.models import Book, Subject
from app.models.book import BOOK_MAX_BYTES
from app.schemas.book import BookLink, BookOut, BookPages, BookUpdate
from app.schemas.progress import SubjectRef
from app.services import book_fetch
from app.services import books as service

router = APIRouter(prefix="/books", tags=["books"])

_ERRORS: dict[int | str, dict[str, str]] = {
    code: {"description": "Standard error envelope"} for code in (401, 403, 404, 413, 422)
}


def _rule_error(problem: service.BookRuleError, message: str) -> AppError:
    return AppError(
        422,
        "VALIDATION_ERROR",
        message,
        details=[{"field": field, "issue": issue} for field, issue in problem.problems],
    )


def _book(db: DbSession, book_id: uuid.UUID) -> Book:
    try:
        return service.get(db, book_id)
    except service.BookNotFoundError:
        raise AppError(404, "NOT_FOUND", "Book not found.") from None


def out(db: DbSession, book: Book) -> BookOut:
    subject = db.get(Subject, book.subject_id) if book.subject_id else None
    return BookOut(
        id=book.id,
        title=book.title,
        subject=SubjectRef(id=subject.id, name=subject.name, kind=subject.kind)
        if subject
        else None,
        source=book.source,
        source_url=book.source_url,
        page_count=book.page_count,
        size_bytes=book.size_bytes,
        archived_at=book.archived_at,
        created_at=book.created_at,
    )


@router.get("", response_model=list[BookOut], responses=_ERRORS)
def list_books(
    user: ActiveUserDep,
    db: DbSession,
    subject_id: uuid.UUID | None = None,
    include_archived: Annotated[bool, Query(description="Muallim only")] = False,
) -> list[BookOut]:
    """Books by title; archived ones only for the Muallim on request."""
    books = service.list_books(db, user, include_archived=include_archived, subject_id=subject_id)
    return [out(db, book) for book in books]


@router.post(
    "/upload", response_model=BookOut, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def upload_book(
    user: MuallimDep,
    db: DbSession,
    title: Annotated[str, Form(max_length=200)],
    file: Annotated[UploadFile, File(description="A PDF, at most 30 MB")],
    subject_id: Annotated[uuid.UUID | None, Form()] = None,
) -> BookOut:
    """Add a book from a PDF (multipart form: ``title``, ``file``, optional ``subject_id``)."""
    data = file.file.read(BOOK_MAX_BYTES + 1)
    if len(data) > BOOK_MAX_BYTES:
        raise AppError(
            413,
            "PAYLOAD_TOO_LARGE",
            "The book was not added.",
            details=[{"field": "file", "issue": "The PDF is larger than 30 MB."}],
        )
    try:
        book = service.add(db, user, title=title, subject_id=subject_id, data=data)
    except service.BookRuleError as problem:
        raise _rule_error(problem, "The book was not added.") from None
    db.commit()
    return out(db, book)


@router.post(
    "/link", response_model=BookOut, status_code=status.HTTP_201_CREATED, responses=_ERRORS
)
def add_book_from_link(body: BookLink, user: MuallimDep, db: DbSession) -> BookOut:
    """Add a book from an https link to a PDF; the server downloads it once and keeps it."""
    try:
        data = book_fetch.fetch_pdf(body.url)
    except book_fetch.LinkError as problem:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "The book was not added.",
            details=[{"field": "url", "issue": str(problem)}],
        ) from None
    try:
        book = service.add(
            db, user, title=body.title, subject_id=body.subject_id, data=data, source_url=body.url
        )
    except service.BookRuleError as problem:
        raise _rule_error(problem, "The book was not added.") from None
    db.commit()
    return out(db, book)


@router.get("/{book_id}", response_model=BookPages, responses=_ERRORS)
def get_book(
    book_id: uuid.UUID, user: ActiveUserDep, db: DbSession, settings: AppSettings
) -> BookPages:
    """A book with its page sizes and a page token (valid six hours). Archived books still
    open, so old lessons can be read."""
    book = _book(db, book_id)
    token, expires = service.page_token(settings.signing_key, book.id)
    return BookPages(
        **out(db, book).model_dump(),
        page_sizes=book.page_sizes,
        page_token=token,
        page_token_expires_at=datetime.fromtimestamp(expires, UTC),
    )


@router.patch("/{book_id}", response_model=BookOut, responses=_ERRORS)
def update_book(book_id: uuid.UUID, body: BookUpdate, user: MuallimDep, db: DbSession) -> BookOut:
    """Rename, move to another subject, archive or restore (audited)."""
    book = _book(db, book_id)
    try:
        book = service.update(db, user, book, body.model_dump(include=body.model_fields_set))
    except service.BookRuleError as problem:
        raise _rule_error(problem, "The book was not changed.") from None
    db.commit()
    return out(db, book)


@router.get(
    "/{book_id}/pages/{page}",
    response_class=Response,
    responses={200: {"content": {"image/jpeg": {}}}, **_ERRORS},
)
def book_page(
    book_id: str,
    page: str,
    db: DbSession,
    settings: AppSettings,
    t: Annotated[str, Query(description="page_token from GET /books/{book_id}")] = "",
    w: Annotated[int, Query(ge=1, le=4000, description="Wanted width in pixels")] = 1080,
) -> Response:
    """One page as a JPEG. Needs the book's page token, not the account token, which is
    checked before anything else in the address."""
    try:
        book_uuid = uuid.UUID(book_id)
        service.check_page_token(settings.signing_key, book_uuid, t)
    except (ValueError, service.PageTokenError):
        raise AppError(401, "UNAUTHENTICATED", "This page link has expired.") from None
    if not page.isdigit():
        raise AppError(404, "NOT_FOUND", "Page not found.")
    book = _book(db, book_uuid)
    try:
        image = service.page_image(db, book, int(page), w, settings.book_cache_dir)
    except service.BookNotFoundError:
        raise AppError(404, "NOT_FOUND", "Page not found.") from None
    return Response(
        image,
        media_type="image/jpeg",
        # The book never changes (a new PDF is a new book), so the phone may keep pages.
        headers={"Cache-Control": "private, max-age=604800, immutable"},
    )
