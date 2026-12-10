from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_health_reports_app_and_database_ok(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": "ok"}


def test_health_returns_503_envelope_when_database_unreachable(test_settings: Settings) -> None:
    unreachable = "postgresql+psycopg://muallim:not-a-real-pw@127.0.0.1:1/muallim_test"
    settings = test_settings.model_copy(
        update={"database_url": unreachable, "db_connect_timeout_seconds": 1}
    )
    with TestClient(create_app(settings), raise_server_exceptions=False) as client:
        response = client.get("/api/v1/health")
    assert response.status_code == 503
    error = response.json()["error"]
    assert error["code"] == "SERVICE_UNAVAILABLE"
    assert error["details"] == [{"field": "db", "issue": "unavailable"}]
    # No credentials, host names or driver messages leak to the client.
    for leaked in ("not-a-real-pw", "127.0.0.1", "psycopg", "connection"):
        assert leaked not in response.text
