"""Docker Compose checks. Skipped when the Docker CLI is not available."""

import json
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

pytestmark = pytest.mark.docker

REPO_ROOT = Path(__file__).resolve().parents[3]
DOCKERFILE = REPO_ROOT / "backend" / "Dockerfile"
PLACEHOLDER_ENV = {"POSTGRES_USER": "placeholder", "POSTGRES_PASSWORD": "placeholder"}


def docker_available() -> bool:
    return shutil.which("docker") is not None


@pytest.fixture(scope="module")
def compose_config() -> dict[str, Any]:
    if not docker_available():
        pytest.skip("Docker CLI not available")
    env = {**os.environ, **PLACEHOLDER_ENV}
    # Only the committed file: a developer's local .env or docker-compose.override.yml
    # (e.g. to reach the API from a phone) must not change what these tests check.
    result = subprocess.run(
        [
            "docker",
            "compose",
            "--file",
            "docker-compose.yml",
            "--env-file",
            os.devnull,
            "config",
            "--format",
            "json",
        ],
        cwd=REPO_ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    config: dict[str, Any] = json.loads(result.stdout)
    return config


def dockerfile_instructions(keyword: str) -> list[str]:
    lines = DOCKERFILE.read_text(encoding="utf-8").splitlines()
    prefix = f"{keyword} "
    return [line.removeprefix(prefix) for line in lines if line.startswith(prefix)]


def test_api_image_starts_uvicorn_without_migrating() -> None:
    (cmd,) = dockerfile_instructions("CMD")
    argv = json.loads(cmd)  # exec form: uvicorn is PID 1 and receives SIGTERM directly
    assert argv[:3] == ["uvicorn", "app.main:create_app", "--factory"]
    assert "alembic" not in cmd
    assert not dockerfile_instructions("ENTRYPOINT")


def test_api_image_can_run_migrations_explicitly() -> None:
    copies = dockerfile_instructions("COPY")
    assert "alembic.ini ./" in copies
    assert "alembic ./alembic" in copies


def test_compose_api_does_not_override_startup(compose_config: dict[str, Any]) -> None:
    api = compose_config["services"]["api"]
    assert api.get("command") is None  # compose reports an unset key as null
    assert api.get("entrypoint") is None


def test_compose_project_is_isolated(compose_config: dict[str, Any]) -> None:
    assert compose_config["name"] == "muallim"


def test_postgres_16_on_localhost_port_5434(compose_config: dict[str, Any]) -> None:
    db = compose_config["services"]["db"]
    assert db["image"].startswith("postgres:16")
    assert db["ports"] == [
        {
            "mode": "ingress",
            "host_ip": "127.0.0.1",
            "target": 5432,
            "published": "5434",
            "protocol": "tcp",
        }
    ]


def test_api_bound_to_localhost_only(compose_config: dict[str, Any]) -> None:
    ports = compose_config["services"]["api"]["ports"]
    assert all(port["host_ip"] == "127.0.0.1" for port in ports)


def test_services_have_health_checks(compose_config: dict[str, Any]) -> None:
    for name in ("db", "api"):
        assert compose_config["services"][name]["healthcheck"]["test"], name
    depends = compose_config["services"]["api"]["depends_on"]["db"]
    assert depends["condition"] == "service_healthy"


def test_database_uses_persistent_volume(compose_config: dict[str, Any]) -> None:
    mounts = compose_config["services"]["db"]["volumes"]
    data = [m for m in mounts if m["target"] == "/var/lib/postgresql/data"]
    assert data
    assert data[0]["type"] == "volume"
    assert "muallim_pgdata" in compose_config["volumes"]


def test_running_containers_report_healthy() -> None:
    if not docker_available():
        pytest.skip("Docker CLI not available")
    result = subprocess.run(
        ["docker", "compose", "ps", "--format", "json"],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    rows = [json.loads(line) for line in result.stdout.splitlines() if line.strip()]
    if result.returncode != 0 or not rows:
        pytest.skip("Muallim containers are not running")
    for row in rows:
        assert row["Health"] == "healthy", row["Service"]
