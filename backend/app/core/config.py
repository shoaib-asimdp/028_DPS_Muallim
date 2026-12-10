"""Application settings, read only from environment variables.

Values come from (highest priority first): explicit arguments, process environment,
then the repository-root ``.env`` file if it exists. ``.env`` is git-ignored; see
``.env.example`` for every supported variable.
"""

import secrets
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import Field, PrivateAttr, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

Environment = Literal["dev", "test", "staging", "prod"]

ROOT_ENV_FILE = Path(__file__).resolve().parents[3] / ".env"
MIN_JWT_SECRET_BYTES = 32
DEFAULT_BCRYPT_ROUNDS = 12


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
        # Never echo submitted values (DB password, secrets) in validation errors / logs.
        hide_input_in_errors=True,
    )

    env: Environment = "dev"
    database_url: str = Field(min_length=1)
    test_database_url: str | None = None
    jwt_secret: SecretStr | None = None
    cors_origins: Annotated[list[str], NoDecode] = Field(default_factory=list)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    enable_docs: bool | None = None
    db_connect_timeout_seconds: int = Field(default=5, ge=1, le=60)
    # bcrypt cost factor. Only the test environment may go below 12 (for speed).
    bcrypt_rounds: int = Field(default=DEFAULT_BCRYPT_ROUNDS, ge=4, le=16)
    access_token_minutes: int = Field(default=15, ge=1, le=60)
    refresh_token_days: int = Field(default=30, ge=1, le=90)
    # Sign-in attempts allowed per client address in the window (0 = no limit), MU-062.
    login_attempts_per_address: int = Field(default=20, ge=0, le=1000)
    login_window_minutes: int = Field(default=15, ge=1, le=1440)
    # Push notifications through Expo (MU-065). Off unless turned on; the access token is
    # only needed when "enhanced push security" is on in the Expo account.
    push_enabled: bool = False
    expo_push_access_token: SecretStr | None = None
    # Book page images (MU-070) are cached here; deleting it is safe (pages are made again).
    book_cache_dir: str = Field(
        default_factory=lambda: str(Path(tempfile.gettempdir()) / "muallim-book-pages")
    )

    _jwt_secret_is_ephemeral: bool = PrivateAttr(default=False)

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator(
        "enable_docs", "jwt_secret", "test_database_url", "expo_push_access_token", mode="before"
    )
    @classmethod
    def _empty_as_none(cls, value: object) -> object:
        return None if value == "" else value

    @model_validator(mode="after")
    def _check_deployed_requirements(self) -> Self:
        if self.is_deployed:
            secret = self.jwt_secret.get_secret_value() if self.jwt_secret else ""
            if len(secret.encode()) < MIN_JWT_SECRET_BYTES:
                raise ValueError(
                    f"JWT_SECRET must be set and at least {MIN_JWT_SECRET_BYTES} bytes "
                    f"when ENV={self.env}"
                )
            if "*" in self.cors_origins:
                raise ValueError(f"CORS_ORIGINS must not contain '*' when ENV={self.env}")
        elif self.jwt_secret is None:
            # dev/test only: a random per-process secret, so signing always works. Tokens
            # stop working when the process restarts; set JWT_SECRET to avoid that.
            self.jwt_secret = SecretStr(secrets.token_urlsafe(48))
            self._jwt_secret_is_ephemeral = True
        if self.env != "test" and self.bcrypt_rounds < DEFAULT_BCRYPT_ROUNDS:
            raise ValueError(
                f"BCRYPT_ROUNDS must be at least {DEFAULT_BCRYPT_ROUNDS} when ENV={self.env}"
            )
        return self

    @property
    def signing_key(self) -> str:
        """The JWT signing secret (always set after validation)."""
        if self.jwt_secret is None:  # pragma: no cover - the model validator always sets it
            raise RuntimeError("JWT secret is not configured")
        return self.jwt_secret.get_secret_value()

    @property
    def jwt_secret_is_ephemeral(self) -> bool:
        """True when dev/test generated a random secret because JWT_SECRET was unset."""
        return self._jwt_secret_is_ephemeral

    @property
    def is_deployed(self) -> bool:
        return self.env in ("staging", "prod")

    @property
    def docs_enabled(self) -> bool:
        if self.enable_docs is not None:
            return self.enable_docs
        return not self.is_deployed


@lru_cache
def get_settings() -> Settings:
    return Settings()  # values come from the environment
