"""Application startup, error envelope, request validation, request IDs and CORS."""

from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import Field

from app.core.config import Settings
from app.core.errors import AppError
from app.main import create_app
from app.schemas.base import APIModel


class EchoIn(APIModel):
    name: str = Field(min_length=1, max_length=5)
    count: int


def add_probe_routes(app: FastAPI) -> None:
    @app.post("/api/v1/_probe/echo")
    def echo(payload: EchoIn) -> dict[str, Any]:
        return payload.model_dump()

    @app.get("/api/v1/_probe/conflict")
    def conflict() -> None:
        raise AppError(409, "CONFLICT", "Already exists.", [{"field": "name", "issue": "taken"}])

    @app.get("/api/v1/_probe/crash")
    def crash() -> None:
        raise RuntimeError("boom: postgresql://user:hunter2@db/secret")


@pytest.fixture
def probe_client(app: FastAPI) -> Any:
    add_probe_routes(app)
    with TestClient(app, raise_server_exceptions=False) as client:
        yield client


def assert_envelope(body: dict[str, Any], code: str) -> None:
    assert set(body) == {"error"}
    error = body["error"]
    assert set(error) == {"code", "message", "details", "request_id"}
    assert error["code"] == code
    assert isinstance(error["message"], str)
    assert error["message"]
    assert isinstance(error["details"], list)
    assert isinstance(error["request_id"], str)
    assert error["request_id"]


def test_app_starts_and_serves_openapi_in_test_env(client: TestClient) -> None:
    response = client.get("/api/v1/openapi.json")
    assert response.status_code == 200
    assert "/api/v1/health" in response.json()["paths"]


def test_docs_disabled_when_configured(test_settings: Settings) -> None:
    app = create_app(test_settings.model_copy(update={"enable_docs": False}))
    with TestClient(app) as client:
        assert client.get("/api/v1/openapi.json").status_code == 404
        assert client.get("/api/v1/docs").status_code == 404


def test_unknown_route_returns_404_envelope(client: TestClient) -> None:
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    assert_envelope(response.json(), "NOT_FOUND")
    assert response.json()["error"]["request_id"] == response.headers["X-Request-ID"]


def test_wrong_method_returns_405_envelope(client: TestClient) -> None:
    response = client.delete("/api/v1/health")
    assert response.status_code == 405
    assert_envelope(response.json(), "METHOD_NOT_ALLOWED")


def test_unknown_body_field_rejected(probe_client: TestClient) -> None:
    response = probe_client.post(
        "/api/v1/_probe/echo", json={"name": "ali", "count": 1, "role": "muallim"}
    )
    assert response.status_code == 422
    body = response.json()
    assert_envelope(body, "VALIDATION_ERROR")
    assert {"field": "role", "issue": "Extra inputs are not permitted"} in body["error"]["details"]


def test_validation_details_name_fields_and_never_echo_values(probe_client: TestClient) -> None:
    response = probe_client.post(
        "/api/v1/_probe/echo", json={"name": "too-long-hunter2", "count": "many"}
    )
    assert response.status_code == 422
    fields = {d["field"] for d in response.json()["error"]["details"]}
    assert fields == {"name", "count"}
    assert "hunter2" not in response.text
    assert "many" not in response.text


def test_malformed_json_returns_validation_envelope(probe_client: TestClient) -> None:
    response = probe_client.post(
        "/api/v1/_probe/echo",
        content=b'{"name": ',
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert_envelope(response.json(), "VALIDATION_ERROR")


def test_valid_body_is_accepted_and_stripped(probe_client: TestClient) -> None:
    response = probe_client.post("/api/v1/_probe/echo", json={"name": "  ali ", "count": 2})
    assert response.status_code == 200
    assert response.json() == {"name": "ali", "count": 2}


def test_app_error_uses_envelope(probe_client: TestClient) -> None:
    response = probe_client.get("/api/v1/_probe/conflict")
    assert response.status_code == 409
    assert_envelope(response.json(), "CONFLICT")
    assert response.json()["error"]["details"] == [{"field": "name", "issue": "taken"}]


def test_unhandled_error_returns_500_without_internals(probe_client: TestClient) -> None:
    response = probe_client.get("/api/v1/_probe/crash")
    assert response.status_code == 500
    assert_envelope(response.json(), "INTERNAL_ERROR")
    for leaked in ("boom", "hunter2", "Traceback", "RuntimeError", "postgresql"):
        assert leaked not in response.text
    assert response.headers["X-Request-ID"] == response.json()["error"]["request_id"]


def test_valid_client_request_id_is_echoed(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"X-Request-ID": "abc12345-def"})
    assert response.headers["X-Request-ID"] == "abc12345-def"


def test_unsafe_client_request_id_is_replaced(client: TestClient) -> None:
    response = client.get("/api/v1/nope", headers={"X-Request-ID": "bad id\r\nX-Evil: 1"})
    request_id = response.headers["X-Request-ID"]
    assert request_id != "bad id\r\nX-Evil: 1"
    assert len(request_id) == 32
    assert response.json()["error"]["request_id"] == request_id


def test_cors_allows_only_configured_origins(test_settings: Settings) -> None:
    settings = test_settings.model_copy(update={"cors_origins": ["https://app.example"]})
    with TestClient(create_app(settings)) as client:
        preflight = {"Access-Control-Request-Method": "GET"}
        allowed = client.options(
            "/api/v1/health", headers={"Origin": "https://app.example", **preflight}
        )
        denied = client.options(
            "/api/v1/health", headers={"Origin": "https://evil.example", **preflight}
        )
    assert allowed.headers.get("access-control-allow-origin") == "https://app.example"
    assert "access-control-allow-origin" not in denied.headers


def test_no_cors_headers_when_no_origins_configured(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"Origin": "https://app.example"})
    assert "access-control-allow-origin" not in response.headers
