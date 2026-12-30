from __future__ import annotations

from typing import Any

import uvicorn
from linearml_core.auth import is_production
from pydantic_settings import BaseSettings, SettingsConfigDict

from linearml_voice.api import create_app
from linearml_voice.config import VoiceSettings


class _LogSettings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")
    log_level: str = "info"


def __getattr__(name: str) -> Any:
    if name == "app":
        instance = create_app()
        globals()["app"] = instance
        return instance
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def run() -> None:
    settings = VoiceSettings.from_env()
    uvicorn_kwargs: dict[str, Any] = {
        "host": settings.host,
        "port": settings.port,
        "log_level": _LogSettings().log_level.lower(),
        "timeout_graceful_shutdown": 20,
    }
    if is_production(settings.environment):
        uvicorn_kwargs["log_config"] = None
    uvicorn.run(create_app(settings), **uvicorn_kwargs)


if __name__ == "__main__":
    run()
