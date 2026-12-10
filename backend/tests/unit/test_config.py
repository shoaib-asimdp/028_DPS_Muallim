from typing import Any

import pytest
from pydantic import ValidationError

from app.core.config import MIN_JWT_SECRET_BYTES, Settings

DB_URL = "postgresql+psycopg://user:pw@localhost:5434/example_test"
SETTING_ENV_VARS = (
    "ENV",
    "DATABASE_URL",
    "TEST_DATABASE_URL",
    "JWT_SECRET",
    "CORS_ORIGINS",
    "LOG_LEVEL",
    "ENABLE_DOCS",
    "DB_CONNECT_TIMEOUT_SECONDS",
    "BCRYPT_ROUNDS",
)


@pytest.fixture(autouse=True)
def _isolated_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in SETTING_ENV_VARS:
        monkeypatch.delenv(name, raising=False)


def make(**overrides: Any) -> Settings:
    values: dict[str, Any] = {"database_url": DB_URL, **overrides}
    return Settings(_env_file=None, **values)


def test_dev_defaults_without_secret() -> None:
    settings = make()
    assert settings.env == "dev"
    # dev without JWT_SECRET gets a random per-process signing key (with a startup warning)
    assert settings.jwt_secret_is_ephemeral is True
    assert len(settings.signing_key.encode()) >= MIN_JWT_SECRET_BYTES
    assert settings.docs_enabled is True
    assert settings.cors_origins == []


@pytest.mark.parametrize("env", ["staging", "prod"])
def test_deployed_env_requires_jwt_secret(env: str) -> None:
    with pytest.raises(ValidationError, match="JWT_SECRET"):
        make(env=env)


@pytest.mark.parametrize("env", ["staging", "prod"])
def test_deployed_env_rejects_short_jwt_secret(env: str) -> None:
    with pytest.raises(ValidationError, match="JWT_SECRET"):
        make(env=env, jwt_secret="x" * (MIN_JWT_SECRET_BYTES - 1))


def test_prod_accepts_long_enough_secret_and_disables_docs() -> None:
    settings = make(env="prod", jwt_secret="x" * MIN_JWT_SECRET_BYTES)
    assert settings.docs_enabled is False
    assert settings.jwt_secret is not None
    assert "x" * MIN_JWT_SECRET_BYTES not in repr(settings)  # secret is masked


def test_validation_errors_do_not_leak_secrets() -> None:
    url = "postgresql+psycopg://user:db-pass-hunter2@localhost:5434/x_test"
    with pytest.raises(ValidationError) as excinfo:
        make(env="prod", database_url=url, jwt_secret="short-secret-hunter2")
    message = str(excinfo.value)
    assert "JWT_SECRET" in message
    assert "hunter2" not in message


def test_enable_docs_explicit_override() -> None:
    settings = make(env="prod", jwt_secret="x" * 40, enable_docs=True)
    assert settings.docs_enabled is True


def test_reads_values_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ENV", "staging")
    monkeypatch.setenv("DATABASE_URL", DB_URL)
    monkeypatch.setenv("JWT_SECRET", "s" * 48)
    monkeypatch.setenv("CORS_ORIGINS", "https://a.example, https://b.example ,")
    monkeypatch.setenv("LOG_LEVEL", "WARNING")
    settings = Settings(_env_file=None)
    assert settings.env == "staging"
    assert settings.cors_origins == ["https://a.example", "https://b.example"]
    assert settings.log_level == "WARNING"


def test_empty_strings_in_environment_mean_unset(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", DB_URL)
    monkeypatch.setenv("JWT_SECRET", "")
    monkeypatch.setenv("ENABLE_DOCS", "")
    settings = Settings(_env_file=None)
    assert settings.jwt_secret_is_ephemeral is True  # empty JWT_SECRET counts as unset
    assert settings.enable_docs is None


def test_database_url_is_required() -> None:
    with pytest.raises(ValidationError, match="database_url"):
        Settings(_env_file=None)


def test_unknown_environment_name_rejected() -> None:
    with pytest.raises(ValidationError):
        make(env="production")


def test_wildcard_cors_refused_when_deployed() -> None:
    with pytest.raises(ValidationError, match="CORS_ORIGINS"):
        make(env="prod", jwt_secret="x" * 40, cors_origins="*")


def test_wildcard_cors_allowed_in_dev() -> None:
    assert make(cors_origins="*").cors_origins == ["*"]


def test_bcrypt_rounds_default_to_12() -> None:
    assert make().bcrypt_rounds == 12


def test_only_the_test_environment_may_lower_bcrypt_rounds() -> None:
    assert make(env="test", bcrypt_rounds=4).bcrypt_rounds == 4
    with pytest.raises(ValidationError, match="BCRYPT_ROUNDS must be at least 12"):
        make(env="dev", bcrypt_rounds=10)
    with pytest.raises(ValidationError, match="BCRYPT_ROUNDS"):
        make(env="prod", jwt_secret="x" * MIN_JWT_SECRET_BYTES, bcrypt_rounds=4)


def test_bcrypt_rounds_upper_bound() -> None:
    with pytest.raises(ValidationError):
        make(bcrypt_rounds=17)


def test_configured_jwt_secret_is_used_as_is() -> None:
    settings = make(jwt_secret="s" * 40)
    assert settings.signing_key == "s" * 40
    assert settings.jwt_secret_is_ephemeral is False


def test_each_dev_process_gets_a_different_random_secret() -> None:
    assert make().signing_key != make().signing_key


def test_token_lifetimes_default_to_15_minutes_and_30_days() -> None:
    settings = make()
    assert settings.access_token_minutes == 15
    assert settings.refresh_token_days == 30
