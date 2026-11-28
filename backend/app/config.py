"""Typed application configuration using Pydantic Settings."""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

_DEFAULT_DEV_JWT_SECRET = (
    "envirometer-local-dev-secret-change-in-production-min-32-chars"
)
_EXAMPLE_PLACEHOLDER_SECRET = (
    "change-this-to-a-long-random-production-secret-key-min-32-chars"
)
_MIN_PROD_SECRET_LEN = 32


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    debug: bool = False
    database_url: str = "sqlite+aiosqlite:///./envirometer.db"

    jwt_secret: str = _DEFAULT_DEV_JWT_SECRET
    jwt_expire_minutes: int = 30
    refresh_expire_days: int = 7

    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    llm_provider: Literal["gemini", "openai", "openai_compatible"] = "gemini"
    llm_model: str = "gemini-2.5-flash"
    gemini_embedding_model: str = "text-embedding-004"
    llm_api_key: str = ""
    llm_base_url: str = ""

    google_maps_api_key: str = ""
    google_client_id: str = ""

    open_meteo_base_url: str = "https://air-quality-api.open-meteo.com/v1/air-quality"
    open_meteo_geocoding_url: str = "https://geocoding-api.open-meteo.com/v1/search"
    open_meteo_timeout_seconds: float = 8.0

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        """Parse JSON array or comma-separated CORS origins strings."""
        if not isinstance(value, str):
            return value
        stripped = value.strip()
        if stripped.startswith("["):
            parsed = json.loads(stripped)
            if isinstance(parsed, list):
                return [str(item).strip() for item in parsed if str(item).strip()]
        return [origin.strip() for origin in stripped.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_production_secret(self) -> Settings:
        """Refuse to boot in production with weak or placeholder JWT secrets."""
        secret = self.jwt_secret.strip()
        weak_placeholders = {_DEFAULT_DEV_JWT_SECRET, _EXAMPLE_PLACEHOLDER_SECRET}
        if self.is_production and (
            secret in weak_placeholders or len(secret) < _MIN_PROD_SECRET_LEN
        ):
            msg = "JWT_SECRET must be a strong 32+ char secret in production."
            raise ValueError(msg)
        return self

    @property
    def is_production(self) -> bool:
        """Return True when running in a production environment."""
        return self.app_env.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    """Return cached singleton settings instance."""
    return Settings()
