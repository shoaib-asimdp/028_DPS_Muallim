"""MU-061: security headers and the access-log filter (no database needed)."""

import logging

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.logging import StripQueryString
from app.main import create_app

URL = "postgresql+psycopg://x@localhost/x_test"
SECRET = "s" * 40  # test-only value


def client_for(**overrides: object) -> TestClient:
    settings = Settings(database_url=URL, **overrides)  # type: ignore[arg-type]
    return TestClient(create_app(settings))


def test_every_response_carries_the_headers() -> None:
    client = client_for(env="test")
    for response in (
        client.get("/api/v1/no-such-route"),  # 404
        client.get("/api/v1/auth/me"),  # 401
        client.post("/api/v1/auth/login", json={}),  # 422
    ):
        headers = response.headers
        assert headers["x-content-type-options"] == "nosniff"
        assert headers["x-frame-options"] == "DENY"
        assert headers["referrer-policy"] == "no-referrer"
        assert headers["cache-control"] == "no-store"
        assert headers["content-security-policy"] == "default-src 'none'; frame-ancestors 'none'"
        assert "strict-transport-security" not in headers  # not on plain HTTP in development


def test_unexpected_errors_carry_the_headers_too() -> None:
    app = create_app(Settings(database_url=URL, env="prod", jwt_secret=SECRET))

    @app.get("/boom")
    def boom() -> None:
        raise RuntimeError("test failure")

    logging.getLogger("app").disabled = True
    try:
        response = TestClient(app, raise_server_exceptions=False).get("/boom")
    finally:
        logging.getLogger("app").disabled = False
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "INTERNAL_ERROR"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["strict-transport-security"].startswith("max-age=")


def test_deployed_adds_hsts_and_hides_the_docs() -> None:
    client = client_for(env="prod", jwt_secret=SECRET)
    response = client.get("/api/v1/docs")
    assert response.status_code == 404
    assert response.headers["strict-transport-security"] == "max-age=31536000; includeSubDomains"
    assert client.get("/api/v1/openapi.json").status_code == 404


def test_the_development_docs_page_can_load_its_scripts() -> None:
    client = client_for(env="dev")
    response = client.get("/api/v1/docs")
    assert response.status_code == 200
    assert "content-security-policy" not in response.headers
    assert response.headers["x-content-type-options"] == "nosniff"


def access_record(path: str) -> logging.LogRecord:
    return logging.LogRecord(
        "uvicorn.access",
        logging.INFO,
        __file__,
        1,
        '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1:5000", "GET", path, "1.1", 200),
        None,
    )


def test_access_log_lines_keep_the_path_but_not_the_query() -> None:
    record = access_record("/api/v1/students?q=Aisha%20Khan&limit=20")
    assert StripQueryString().filter(record) is True
    assert record.getMessage() == '127.0.0.1:5000 - "GET /api/v1/students HTTP/1.1" 200'
    plain = access_record("/api/v1/health")
    StripQueryString().filter(plain)
    assert plain.getMessage() == '127.0.0.1:5000 - "GET /api/v1/health HTTP/1.1" 200'


def test_the_filter_is_installed_on_uvicorns_access_log() -> None:
    client_for(env="test")
    filters = logging.getLogger("uvicorn.access").filters
    assert sum(isinstance(item, StripQueryString) for item in filters) == 1
