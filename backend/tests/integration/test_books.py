"""MU-070: books added as a PDF or a link, read as page images, and used in lessons."""

import io
import uuid
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models import AuditLog, BookFile, Notification
from app.services import book_fetch, books
from tests.conftest import TEST_JWT_SECRET
from tests.integration.conftest import People
from tests.integration.test_progress import record, subject_id

API = "/api/v1"


def make_pdf(pages: int = 3) -> bytes:
    """A small PDF: portrait pages, the last one landscape."""
    sizes = [(300, 400)] * (pages - 1) + [(400, 300)]
    images = [Image.new("RGB", size, "white") for size in sizes]
    out = io.BytesIO()
    images[0].save(out, format="PDF", save_all=True, append_images=images[1:])
    return out.getvalue()


def upload(
    client: TestClient,
    people: People,
    *,
    title: str = "Noorani Qaida",
    data: bytes | None = None,
    subject: str | None = None,
    role: str = "muallim",
) -> Any:
    form = {"title": title}
    if subject:
        form["subject_id"] = subject
    return client.post(
        f"{API}/books/upload",
        data=form,
        files={"file": ("qaida.pdf", data if data is not None else make_pdf(), "application/pdf")},
        headers=people.as_role(role),
    )


@pytest.fixture
def cache(tmp_path: Path, client: TestClient) -> Path:
    """Page images go to a fresh folder for each test."""
    client.app.state.settings.book_cache_dir = str(tmp_path)  # type: ignore[attr-defined]
    return tmp_path


def problems(response: Any) -> list[tuple[str, str]]:
    return [(d["field"], d["issue"]) for d in response.json()["error"]["details"]]


# --- adding books --------------------------------------------------------------------------


def test_the_muallim_uploads_a_pdf_and_everyone_can_read_it(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    qaida = subject_id(client, people, "Noorani Qaida")
    response = upload(client, people, subject=qaida, title="  Noorani   Qaida ")
    assert response.status_code == 201, response.text
    book = response.json()
    assert book["title"] == "Noorani Qaida"
    assert book["subject"]["name"] == "Noorani Qaida"
    assert book["source"] == "upload"
    assert book["source_url"] is None
    assert book["page_count"] == 3
    for role in ("parent", "student", "muallim"):
        listed = client.get(f"{API}/books", headers=people.as_role(role)).json()
        assert [b["id"] for b in listed] == [book["id"]]
    detail = client.get(f"{API}/books/{book['id']}", headers=people.student).json()
    assert detail["page_sizes"] == [[300.0, 400.0], [300.0, 400.0], [400.0, 300.0]]
    assert detail["page_token"]
    with session_factory() as db:
        stored = db.get(BookFile, uuid.UUID(book["id"]))
        assert stored is not None
        assert stored.data.startswith(b"%PDF-")
        actions = db.scalars(
            select(AuditLog.action).where(AuditLog.entity_id == uuid.UUID(book["id"]))
        ).all()
    assert actions == ["create"]
    by_subject = client.get(
        f"{API}/books", params={"subject_id": subject_id(client, people)}, headers=people.muallim
    )
    assert by_subject.json() == []


def test_only_readable_pdfs_within_the_limits_are_added(
    client: TestClient, people: People, monkeypatch: pytest.MonkeyPatch
) -> None:
    not_pdf = upload(client, people, data=b"hello, this is text")
    assert not_pdf.status_code == 422
    assert problems(not_pdf) == [("file", "This is not a PDF.")]
    damaged = upload(client, people, data=b"%PDF-1.4 nothing else")
    assert problems(damaged) == [
        ("file", "The PDF could not be read (it may be damaged or password protected).")
    ]
    empty = upload(client, people, data=b"")
    assert problems(empty) == [("file", "The file is empty.")]
    blank = upload(client, people, title="   ")
    assert blank.status_code == 422
    monkeypatch.setattr(books, "BOOK_MAX_PAGES", 2)
    too_long = upload(client, people)
    assert problems(too_long) == [("file", "The PDF has more than 2 pages.")]
    from app.api.v1 import books as routes

    monkeypatch.setattr(routes, "BOOK_MAX_BYTES", 100)
    too_big = upload(client, people)
    assert too_big.status_code == 413
    assert problems(too_big) == [("file", "The PDF is larger than 30 MB.")]
    assert client.get(f"{API}/books", headers=people.muallim).json() == []


def test_a_book_from_a_link_is_downloaded_once(
    client: TestClient, people: People, monkeypatch: pytest.MonkeyPatch
) -> None:
    asked: list[str] = []

    def fake_fetch(url: str) -> bytes:
        asked.append(url)
        return make_pdf(5)

    monkeypatch.setattr(book_fetch, "fetch_pdf", fake_fetch)
    link = "https://books.example/qaida.pdf"
    response = client.post(
        f"{API}/books/link", json={"title": "Qaida", "url": link}, headers=people.muallim
    )
    assert response.status_code == 201, response.text
    assert response.json()["source"] == "link"
    assert response.json()["source_url"] == link
    assert response.json()["page_count"] == 5
    assert asked == [link]

    def refuse(url: str) -> bytes:
        raise book_fetch.LinkError("Links to private or local network addresses are not allowed.")

    monkeypatch.setattr(book_fetch, "fetch_pdf", refuse)
    refused = client.post(
        f"{API}/books/link",
        json={"title": "Inside", "url": "https://10.0.0.1/a.pdf"},
        headers=people.muallim,
    )
    assert refused.status_code == 422
    assert problems(refused) == [
        ("url", "Links to private or local network addresses are not allowed.")
    ]
    monkeypatch.setattr(book_fetch, "fetch_pdf", lambda url: b"<html>a web page</html>")
    page = client.post(
        f"{API}/books/link", json={"title": "Page", "url": link}, headers=people.muallim
    )
    assert problems(page) == [("url", "This is not a PDF.")]


def test_books_are_renamed_moved_and_archived(client: TestClient, people: People) -> None:
    book = upload(client, people).json()
    url = f"{API}/books/{book['id']}"
    qaida = subject_id(client, people, "Noorani Qaida")
    changed = client.patch(
        url, json={"title": "Qaida (new edition)", "subject_id": qaida}, headers=people.muallim
    )
    assert changed.json()["title"] == "Qaida (new edition)"
    assert changed.json()["subject"]["id"] == qaida
    archived = client.patch(url, json={"archived": True}, headers=people.muallim).json()
    assert archived["archived_at"] is not None
    assert client.get(f"{API}/books", headers=people.parent).json() == []
    assert client.get(f"{API}/books", headers=people.muallim).json() == []
    shown = client.get(f"{API}/books?include_archived=true", headers=people.muallim).json()
    assert [b["id"] for b in shown] == [book["id"]]
    # Families never see archived books listed, but old lessons still open them.
    assert client.get(f"{API}/books?include_archived=true", headers=people.parent).json() == []
    assert client.get(url, headers=people.parent).status_code == 200
    restored = client.patch(url, json={"archived": False}, headers=people.muallim).json()
    assert restored["archived_at"] is None
    assert client.patch(url, json={"title": " "}, headers=people.muallim).status_code == 422
    missing = client.patch(f"{API}/books/{uuid.uuid4()}", json={}, headers=people.muallim)
    assert missing.status_code == 404


# --- pages ---------------------------------------------------------------------------------


def test_pages_are_images_behind_the_books_token(
    client: TestClient, people: People, cache: Path
) -> None:
    book = upload(client, people).json()
    response = client.get(f"{API}/books/{book['id']}", headers=people.parent)
    assert response.headers["cache-control"] == "no-store"  # JSON is never cached
    detail = response.json()
    page = f"{API}/books/{book['id']}/pages"
    token = detail["page_token"]

    first = client.get(f"{page}/1", params={"t": token, "w": 700})
    assert first.status_code == 200
    assert first.headers["content-type"] == "image/jpeg"
    assert "immutable" in first.headers["cache-control"]
    image = Image.open(io.BytesIO(first.content))
    assert image.size == (720, 960)  # the next offered width, same shape as the page
    landscape = Image.open(io.BytesIO(client.get(f"{page}/3", params={"t": token}).content))
    assert landscape.size == (1080, 810)
    cached = list(cache.rglob("*.jpg"))
    assert len(cached) == 2
    assert client.get(f"{page}/1", params={"t": token, "w": 700}).content == first.content

    assert client.get(f"{page}/1").status_code == 401
    assert client.get(f"{page}/1", params={"t": "123.abc"}).status_code == 401
    other = upload(client, people, title="Other").json()
    other_token = client.get(f"{API}/books/{other['id']}", headers=people.muallim).json()
    assert client.get(f"{page}/1", params={"t": other_token["page_token"]}).status_code == 401
    expired, _ = books.page_token(TEST_JWT_SECRET, uuid.UUID(book["id"]), now=0)
    assert client.get(f"{page}/1", params={"t": expired}).status_code == 401
    for wrong in ("0", "4", "x"):
        assert client.get(f"{page}/{wrong}", params={"t": token}).status_code == 404


def test_reading_needs_a_signed_in_user(client: TestClient, people: People) -> None:
    book = upload(client, people).json()
    assert client.get(f"{API}/books").status_code == 401
    assert client.get(f"{API}/books/{book['id']}").status_code == 401
    assert client.get(f"{API}/books/{uuid.uuid4()}", headers=people.muallim).status_code == 404


# --- lessons in a book ---------------------------------------------------------------------


def qaida_lesson(client: TestClient, people: People, book: dict[str, Any], **body: Any) -> Any:
    return record(
        client,
        people,
        people.child_a,
        subject_id=subject_id(client, people, "Noorani Qaida"),
        surah_from=None,
        ayah_from=None,
        ayah_to=None,
        book_id=book["id"],
        **body,
    )


def test_a_lesson_keeps_its_book_and_pages(
    client: TestClient, people: People, session_factory: sessionmaker[Session]
) -> None:
    book = upload(client, people, title="Qaida, Madani print").json()
    saved = qaida_lesson(client, people, book, page_from=2, page_to=3)
    assert saved.status_code == 201, saved.text
    assert saved.json()["book"] == {"id": book["id"], "title": "Qaida, Madani print"}
    assert (saved.json()["page_from"], saved.json()["page_to"]) == (2, 3)

    for role in ("parent", "student"):
        listed = client.get(
            f"{API}/students/{people.child_a}/progress", headers=people.as_role(role)
        ).json()["items"]
        assert listed[0]["book"]["title"] == "Qaida, Madani print"
    summary = client.get(
        f"{API}/students/{people.child_a}/progress/summary", headers=people.parent
    ).json()
    assert summary[0]["latest"]["book"]["id"] == book["id"]
    with session_factory() as db:
        bodies = db.scalars(select(Notification.body)).all()
    assert "Noorani Qaida · Sabaq · Qaida, Madani print · Pages 2\u20133 · completed" in bodies[0]

    # A Quran lesson has no book.
    quran = record(client, people, people.child_a).json()
    assert quran["book"] is None


def test_pages_must_fit_the_book(client: TestClient, people: People) -> None:
    book = upload(client, people).json()
    beyond = qaida_lesson(client, people, book, page_from=2, page_to=4)
    assert beyond.status_code == 422
    assert problems(beyond) == [("page_to", "Noorani Qaida has 3 pages.")]
    no_pages = qaida_lesson(client, people, book, book_lesson=3)
    assert problems(no_pages) == [("page_from", "Give the pages in the book.")]
    unknown = qaida_lesson(client, people, {"id": str(uuid.uuid4())}, page_from=1)
    assert problems(unknown) == [("book_id", "Choose a book that is in use.")]
    quran_pages = record(
        client,
        people,
        people.child_a,
        surah_from=None,
        ayah_from=None,
        ayah_to=None,
        page_from=605,
    )
    assert problems(quran_pages) == [
        ("page_from", "The Quran has 604 pages; choose the book for others.")
    ]
    too_many = qaida_lesson(client, people, book, page_from=2001)
    assert too_many.status_code == 422


def test_an_archived_book_stays_on_its_lessons_but_takes_no_new_ones(
    client: TestClient, people: People
) -> None:
    book = upload(client, people).json()
    lesson = qaida_lesson(client, people, book, page_from=1).json()
    client.patch(f"{API}/books/{book['id']}", json={"archived": True}, headers=people.muallim)
    refused = qaida_lesson(client, people, book, page_from=2)
    assert problems(refused) == [("book_id", "Choose a book that is in use.")]
    edit = client.patch(
        f"{API}/students/{people.child_a}/progress/{lesson['id']}",
        json={"page_to": 2},
        headers=people.muallim,
    )
    assert edit.status_code == 200, edit.text
    assert edit.json()["book"]["id"] == book["id"]
    dropped = client.patch(
        f"{API}/students/{people.child_a}/progress/{lesson['id']}",
        json={"book_id": None},
        headers=people.muallim,
    )
    assert dropped.json()["book"] is None
    assert (dropped.json()["page_from"], dropped.json()["page_to"]) == (1, 2)


def test_today_saves_book_pages_for_several_students(client: TestClient, people: People) -> None:
    book = upload(client, people).json()
    qaida = subject_id(client, people, "Noorani Qaida")
    rows = [
        {
            "student_id": str(student),
            "subject_id": qaida,
            "entry_date": "2026-12-10",
            "lesson_type": "sabaq",
            "outcome": "completed",
            "book_id": book["id"],
            "page_from": first,
        }
        for student, first in ((people.child_a, 1), (people.child_b, 3))
    ]
    saved = client.post(f"{API}/progress/bulk", json={"entries": rows}, headers=people.muallim)
    assert saved.status_code == 201, saved.text
    assert [item["book"]["id"] for item in saved.json()["items"]] == [book["id"]] * 2
