"""CLI entry point for the unified LinearBits ML gateway."""

from __future__ import annotations

import uvicorn
from linearml_core.auth import is_production
from linearml_core.config import resolve_environment
from linearml_core.serving import UvicornOptions
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class _GatewayServerSettings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    host: str = "0.0.0.0"
    port: int = 8088
    log_level: str = "info"
    limit_concurrency: int = Field(default=128, validation_alias="GATEWAY_LIMIT_CONCURRENCY")
    timeout_keep_alive: int = Field(default=15, validation_alias="GATEWAY_TIMEOUT_KEEP_ALIVE")
    graceful_shutdown_seconds: int = Field(
        default=20, validation_alias="GATEWAY_GRACEFUL_SHUTDOWN_SECONDS"
    )


def main() -> None:
    cfg = _GatewayServerSettings()
    uvicorn_kwargs: UvicornOptions = {
        "factory": True,
        "host": cfg.host,
        "port": cfg.port,
        "log_level": cfg.log_level.lower(),
        "limit_concurrency": cfg.limit_concurrency,
        "timeout_keep_alive": cfg.timeout_keep_alive,
        "timeout_graceful_shutdown": cfg.graceful_shutdown_seconds,
    }
    if is_production(resolve_environment()):
        uvicorn_kwargs["log_config"] = None
    uvicorn.run("linearml_gateway.app:create_app", **uvicorn_kwargs)


if __name__ == "__main__":
    main()
