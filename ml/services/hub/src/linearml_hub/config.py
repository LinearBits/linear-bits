"""Runtime settings for the ML hub control plane."""

from functools import lru_cache
from pathlib import Path

from linearml_core.config import resolve_environment
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class HubSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="LINEAR_ML_HUB__",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    host: str = "127.0.0.1"
    port: int = Field(
        default=8088,
        validation_alias=AliasChoices("PORT", "LINEAR_ML_HUB__PORT"),
    )
    # Prefer LINEAR_ML_HUB__ENVIRONMENT; fall back to shared platform env vars.
    # populate_by_name=True accepts HubSettings(environment=...) in Python/tests.
    environment: str = Field(
        default_factory=lambda: resolve_environment(("LINEAR_ML_HUB__ENVIRONMENT",))
    )
    api_key: str | None = None
    downstream_api_key: str | None = None
    log_level: str = "INFO"
    manifest_path: Path = Field(default_factory=lambda: Path(__file__).with_name("services.toml"))
    probe_timeout_seconds: float = Field(default=2.5, ge=0.1, le=30)
    cache_ttl_seconds: float = Field(default=10, ge=0, le=300)


@lru_cache(maxsize=1)
def get_settings() -> HubSettings:
    return HubSettings()
