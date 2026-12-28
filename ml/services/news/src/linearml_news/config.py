"""Settings for the deterministic News API."""

import os
from typing import Literal, Self

from linearml_core.config import resolve_environment
from pydantic import AliasChoices, BaseModel, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class APISettings(BaseModel):
    """Shared-secret bearer auth for /predict/*.

    The Go backend (internal/platform/mlclient) sends ``Authorization: Bearer
    <key>``. When unset, auth is disabled — dev only, and the app warns loudly.

    Accepts nested ``LINEAR_ML_API__API_KEY`` or flat ``LINEAR_ML_API_KEY`` (pad).
    """

    api_key: str | None = None


class NewsSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="LINEAR_ML_", env_nested_delimiter="__", env_file=".env", extra="ignore"
    )

    news_engine: Literal["real", "hash"] = "hash"
    environment: str = Field(default_factory=resolve_environment)
    api: APISettings = APISettings()
    database_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices("LINEAR_ML_DATABASE_URL", "DATABASE_URL"),
    )
    host: str = "127.0.0.1"
    port: int = Field(default=8094, validation_alias=AliasChoices("PORT", "LINEAR_ML_PORT"))

    @model_validator(mode="after")
    def _alias_flat_api_key(self) -> Self:
        """Copy pad's ``LINEAR_ML_API_KEY`` when the nested key is unset."""
        if (self.api.api_key or "").strip():
            return self
        flat = (os.getenv("LINEAR_ML_API_KEY") or "").strip()
        if not flat:
            return self
        self.api = self.api.model_copy(update={"api_key": flat})
        return self


def get_settings() -> NewsSettings:
    return NewsSettings()
