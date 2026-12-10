"""Download a book's PDF from a link (MU-070), safely.

The server fetches a URL the Muallim typed, so the fetch must not reach the server's own
network (server-side request forgery). Only ``https`` on public addresses: the host name
is resolved, every address must be public, and the connection goes to the address that was
checked (so a second DNS answer cannot swap in a private one). Redirects are followed a
few times, each checked the same way. The body is capped and the whole fetch has a time
limit.
"""

import http.client
import ipaddress
import socket
import ssl
import time
from collections.abc import Callable
from typing import Any
from urllib.parse import urljoin, urlsplit

from app.models.book import BOOK_MAX_BYTES

TIMEOUT_SECONDS = 20
MAX_REDIRECTS = 3
USER_AGENT = "Muallim-book-import/1.0"

Resolver = Callable[..., list[tuple[Any, ...]]]


class LinkError(Exception):
    """Shown to the Muallim on the ``url`` field."""


def public_addresses(host: str, port: int, resolve: Resolver = socket.getaddrinfo) -> list[str]:
    """Every address ``host`` resolves to; LinkError unless all are public."""
    try:
        infos = resolve(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, UnicodeError):
        raise LinkError("The link's address could not be found.") from None
    addresses: list[str] = []
    for info in infos:
        address = ipaddress.ip_address(str(info[4][0]).split("%")[0])
        mapped = getattr(address, "ipv4_mapped", None)
        if not (mapped or address).is_global or address.is_multicast:
            raise LinkError("Links to private or local network addresses are not allowed.")
        addresses.append(str(address))
    if not addresses:
        raise LinkError("The link's address could not be found.")
    return addresses


class _PinnedHTTPSConnection(http.client.HTTPSConnection):
    """HTTPS to ``address``, while checking the certificate and SNI for ``host``."""

    def __init__(self, host: str, port: int, address: str, timeout: float) -> None:
        super().__init__(host, port, timeout=timeout, context=ssl.create_default_context())
        self._address = address

    def connect(self) -> None:
        sock = socket.create_connection((self._address, self.port), self.timeout)
        self.sock = self._context.wrap_socket(sock, server_hostname=self.host)  # type: ignore[attr-defined]


def _check_url(url: str) -> tuple[str, int, str]:
    parts = urlsplit(url)
    if parts.scheme.lower() != "https" or not parts.hostname:
        raise LinkError("Use an https:// link to a PDF.")
    if parts.username or parts.password:
        raise LinkError("Links with a user name or password are not allowed.")
    try:
        port = parts.port or 443
    except ValueError:
        raise LinkError("Use an https:// link to a PDF.") from None
    target = parts.path or "/"
    if parts.query:
        target += f"?{parts.query}"
    return parts.hostname, port, target


def fetch_pdf(
    url: str,
    *,
    max_bytes: int = BOOK_MAX_BYTES,
    resolve: Resolver = socket.getaddrinfo,
    connection: type[_PinnedHTTPSConnection] = _PinnedHTTPSConnection,
) -> bytes:
    """The bytes at ``url`` (following up to three redirects), at most ``max_bytes``."""
    deadline = time.monotonic() + TIMEOUT_SECONDS
    for _ in range(MAX_REDIRECTS + 1):
        host, port, target = _check_url(url)
        address = public_addresses(host, port, resolve)[0]
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise LinkError("The link took too long to answer.")
        conn = connection(host, port, address, remaining)
        try:
            conn.request("GET", target, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
            response = conn.getresponse()
            if response.status in (301, 302, 303, 307, 308):
                location = response.getheader("Location")
                if not location:
                    raise LinkError("The link redirected nowhere.")
                url = urljoin(url, location)
                continue
            if response.status != 200:
                raise LinkError(f"The link answered with an error ({response.status}).")
            declared = response.getheader("Content-Length")
            if declared and declared.isdigit() and int(declared) > max_bytes:
                raise LinkError("The PDF is larger than 30 MB.")
            chunks: list[bytes] = []
            size = 0
            while chunk := response.read(64 * 1024):
                size += len(chunk)
                if size > max_bytes:
                    raise LinkError("The PDF is larger than 30 MB.")
                if time.monotonic() > deadline:
                    raise LinkError("The link took too long to answer.")
                chunks.append(chunk)
            return b"".join(chunks)
        except (OSError, http.client.HTTPException):
            raise LinkError("The link could not be downloaded.") from None
        finally:
            conn.close()
    raise LinkError("The link redirected too many times.")
