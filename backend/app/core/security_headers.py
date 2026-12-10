"""Security headers on every API response (MU-061).

The API serves JSON with personal data to a mobile app, so responses are never cached,
sniffed or framed, and send no referrer. HSTS is added when deployed (HTTPS only there).
The interactive docs page (development only) is left without a CSP so it can load.
A book's page image (MU-070) keeps its own Cache-Control: it is teaching material behind a
signed, expiring address, and the phone should not download each page again.
"""

from starlette.types import ASGIApp, Message, Receive, Scope, Send

BASE_HEADERS: tuple[tuple[bytes, bytes], ...] = (
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"cache-control", b"no-store"),
)
CSP = (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'")
HSTS = (b"strict-transport-security", b"max-age=31536000; includeSubDomains")


def headers_for(*, hsts: bool, csp: bool = True) -> list[tuple[bytes, bytes]]:
    found = list(BASE_HEADERS)
    if csp:
        found.append(CSP)
    if hsts:
        found.append(HSTS)
    return found


def header_dict(*, hsts: bool) -> dict[str, str]:
    """The same headers for responses built outside the middleware (unhandled errors)."""
    return {name.decode(): value.decode() for name, value in headers_for(hsts=hsts)}


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp, *, hsts: bool, docs_path: str | None) -> None:
        self.app = app
        self.hsts = hsts
        self.docs_path = docs_path

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        extra = headers_for(hsts=self.hsts, csp=scope.get("path") != self.docs_path)
        names = {name for name, _ in extra}

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = message.get("headers", [])
                replaced = names
                if any(
                    k.lower() == b"content-type" and v.startswith(b"image/") for k, v in headers
                ) and any(k.lower() == b"cache-control" for k, _ in headers):
                    replaced = names - {b"cache-control"}
                kept = [(k, v) for k, v in headers if k.lower() not in replaced]
                message["headers"] = kept + [(k, v) for k, v in extra if k in replaced]
            await send(message)

        await self.app(scope, receive, send_with_headers)
