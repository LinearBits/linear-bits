"""Runtime settings for the ML hub control plane."""

from functools import lru_cache
from pathlib import Path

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
    port: int = 8088
    # Prefer LINEAR_ML_HUB__ENVIRONMENT; fall back to shared LINEAR_ML_ENVIRONMENT.
    # populate_by_name=True accepts HubSettings(environment=...) in Python/tests.
    environment: str = Field(
        default="development",
        validation_alias=AliasChoices(
            "LINEAR_ML_HUB__ENVIRONMENT",
            "LINEAR_ML_ENVIRONMENT",
        ),
    )
    api_key: str | None = None
    downstream_api_key: str | None = None
    log_level: str = "INFO"
    manifest_path: Path = Field(default_factory=lambda: Path(__file__).with_name("services.toml"))
    probe_timeout_seconds: float = Field(default=2.5, ge=0.1, le=30)
    cache_ttl_seconds: float = Field(default=10, ge=0, le=300)
    training_cache_ttl_seconds: float = Field(default=30, ge=0, le=600)


@lru_cache(maxsize=1)
def get_settings() -> HubSettings:
    return HubSettings()
