"""MU-070: downloading a book from a link reaches public HTTPS addresses only."""

import socket
import uuid
from typing import Any

import pytest

from app.services import book_fetch
from app.services.book_fetch import LinkError, fetch_pdf, public_addresses
from app.services.books import PageTokenError, check_page_token, page_token

PDF = b"%PDF-1.4 a small book"


def resolver(*addresses: str) -> Any:
    def resolve(host: str, port: int, **_: Any) -> list[tuple[Any, ...]]:
        family = socket.AF_INET6 if ":" in addresses[0] else socket.AF_INET
        return [(family, socket.SOCK_STREAM, 6, "", (address, port)) for address in addresses]

    return resolve


@pytest.mark.parametrize(
    "address",
    [
        "127.0.0.1",
        "10.1.2.3",
        "172.16.0.9",
        "192.168.0.11",
        "169.254.169.254",  # cloud metadata
        "100.64.0.1",
        "0.0.0.0",  # noqa: S104 - an address that must be refused
        "::1",
        "fe80::1",
        "fd00::1",
        "::ffff:127.0.0.1",
        "224.0.0.1",
    ],
)
def test_private_and_local_addresses_are_refused(address: str) -> None:
    with pytest.raises(LinkError, match="private or local"):
        public_addresses("books.example", 443, resolver(address))


def test_one_private_answer_is_enough_to_refuse() -> None:
    with pytest.raises(LinkError):
        public_addresses("books.example", 443, resolver("93.184.216.34", "10.0.0.1"))
    assert public_addresses("books.example", 443, resolver("93.184.216.34")) == ["93.184.216.34"]


def test_unknown_hosts_are_refused() -> None:
    def fail(*_: Any, **__: Any) -> list[tuple[Any, ...]]:
        raise socket.gaierror("no such host")

    with pytest.raises(LinkError, match="could not be found"):
        public_addresses("nowhere.example", 443, fail)


class FakeResponse:
    def __init__(self, status: int, body: bytes = b"", headers: dict[str, str] | None = None):
        self.status = status
        self._body = body
        self._headers = headers or {}

    def getheader(self, name: str) -> str | None:
        return self._headers.get(name)

    def read(self, size: int) -> bytes:
        chunk, self._body = self._body[:size], self._body[size:]
        return chunk


def connection_for(answers: dict[str, FakeResponse], seen: list[tuple[str, str, str]]) -> Any:
    class FakeConnection:
        def __init__(self, host: str, port: int, address: str, timeout: float) -> None:
            self.host = host
            self.address = address

        def request(self, method: str, target: str, headers: dict[str, str]) -> None:
            self.target = target
            seen.append((self.host, self.address, target))

        def getresponse(self) -> FakeResponse:
            return answers[f"{self.host}{self.target}"]

        def close(self) -> None:
            pass

    return FakeConnection


def fetch(url: str, answers: dict[str, FakeResponse], **kwargs: Any) -> tuple[bytes, list[Any]]:
    seen: list[tuple[str, str, str]] = []
    resolve = kwargs.pop("resolve", resolver("93.184.216.34"))
    data = fetch_pdf(url, resolve=resolve, connection=connection_for(answers, seen), **kwargs)
    return data, seen


def test_downloads_through_a_checked_redirect_to_the_checked_address() -> None:
    answers = {
        "books.example/qaida?id=7": FakeResponse(302, headers={"Location": "/files/qaida.pdf"}),
        "books.example/files/qaida.pdf": FakeResponse(200, PDF),
    }
    data, seen = fetch("https://books.example/qaida?id=7", answers)
    assert data == PDF
    assert seen == [
        ("books.example", "93.184.216.34", "/qaida?id=7"),
        ("books.example", "93.184.216.34", "/files/qaida.pdf"),
    ]


def test_a_redirect_to_a_private_address_is_refused() -> None:
    answers = {"books.example/a": FakeResponse(302, headers={"Location": "https://inside.lan/x"})}

    def resolve(host: str, port: int, **_: Any) -> list[tuple[Any, ...]]:
        address = "10.0.0.5" if host == "inside.lan" else "93.184.216.34"
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (address, port))]

    with pytest.raises(LinkError, match="private or local"):
        fetch("https://books.example/a", answers, resolve=resolve)


def test_too_many_redirects_and_plain_http_redirects_are_refused() -> None:
    loop = {
        f"books.example/{n}": FakeResponse(302, headers={"Location": f"/{n + 1}"}) for n in range(9)
    }
    with pytest.raises(LinkError, match="too many"):
        fetch("https://books.example/0", loop)
    downgrade = {
        "books.example/a": FakeResponse(301, headers={"Location": "http://books.example/a"})
    }
    with pytest.raises(LinkError, match="https://"):
        fetch("https://books.example/a", downgrade)


@pytest.mark.parametrize(
    "url",
    [
        "http://books.example/q.pdf",
        "ftp://books.example/q.pdf",
        "https://u:p@books.example/q.pdf",
        "file:///etc/passwd",
        "https:///nohost",
    ],
)
def test_only_plain_https_links(url: str) -> None:
    with pytest.raises(LinkError):
        fetch(url, {})


def test_big_files_and_errors_are_refused() -> None:
    declared = {"books.example/a": FakeResponse(200, PDF, {"Content-Length": "999999999"})}
    with pytest.raises(LinkError, match="larger than 30 MB"):
        fetch("https://books.example/a", declared)
    streamed = {"books.example/a": FakeResponse(200, b"x" * 200)}
    with pytest.raises(LinkError, match="larger than 30 MB"):
        fetch("https://books.example/a", streamed, max_bytes=100)
    missing = {"books.example/a": FakeResponse(404)}
    with pytest.raises(LinkError, match="error \\(404\\)"):
        fetch("https://books.example/a", missing)


def test_network_failures_become_a_plain_message(monkeypatch: pytest.MonkeyPatch) -> None:
    class Broken:
        def __init__(self, *_: Any) -> None:
            pass

        def request(self, *_: Any, **__: Any) -> None:
            raise OSError("connection reset")

        def close(self) -> None:
            pass

    with pytest.raises(LinkError, match="could not be downloaded"):
        fetch_pdf("https://books.example/a", resolve=resolver("93.184.216.34"), connection=Broken)  # type: ignore[arg-type]
    assert book_fetch.MAX_REDIRECTS == 3


# --- page tokens -------------------------------------------------------------------------------


def test_page_tokens_are_for_one_book_and_expire() -> None:
    book, other = uuid.uuid4(), uuid.uuid4()
    token, expires = page_token("key", book, now=1_000)
    assert expires == 1_000 + 6 * 3600
    check_page_token("key", book, token, now=2_000)
    signature = token.split(".")[1]
    wrong: list[tuple[str, uuid.UUID, str, float]] = [
        ("key", other, token, 2_000),
        ("other key", book, token, 2_000),
        ("key", book, token, expires + 1),
        ("key", book, f"{expires + 999}.{signature}", 2_000),
        ("key", book, "", 2_000),
        ("key", book, "abc.def", 2_000),
    ]
    for key, which, given, at in wrong:
        with pytest.raises(PageTokenError):
            check_page_token(key, which, given, now=at)
