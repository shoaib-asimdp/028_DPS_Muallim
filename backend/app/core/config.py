"""Application settings, read only from environment variables.

Values come from (highest priority first): explicit arguments, process environment,
then the repository-root ``.env`` file if it exists. ``.env`` is git-ignored; see
``.env.example`` for every supported variable.
"""

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import Field, SecretStr, field_validator, model_validator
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

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("enable_docs", "jwt_secret", "test_database_url", mode="before")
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
        if self.env != "test" and self.bcrypt_rounds < DEFAULT_BCRYPT_ROUNDS:
            raise ValueError(
                f"BCRYPT_ROUNDS must be at least {DEFAULT_BCRYPT_ROUNDS} when ENV={self.env}"
            )
        return self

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
