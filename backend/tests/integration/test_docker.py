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
PLACEHOLDER_ENV = {"POSTGRES_USER": "placeholder", "POSTGRES_PASSWORD": "placeholder"}


def docker_available() -> bool:
    return shutil.which("docker") is not None


@pytest.fixture(scope="module")
def compose_config() -> dict[str, Any]:
    if not docker_available():
        pytest.skip("Docker CLI not available")
    env = {**os.environ, **PLACEHOLDER_ENV}
    result = subprocess.run(
        ["docker", "compose", "--env-file", os.devnull, "config", "--format", "json"],
        cwd=REPO_ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    config: dict[str, Any] = json.loads(result.stdout)
    return config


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
