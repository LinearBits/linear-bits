from __future__ import annotations

from typing import Any

import uvicorn

from linearml_voice.api import create_app
from linearml_voice.config import VoiceSettings


def __getattr__(name: str) -> Any:
    if name == "app":
        instance = create_app()
        globals()["app"] = instance
        return instance
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def run() -> None:
    settings = VoiceSettings.from_env()
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        log_config=None,
    )


if __name__ == "__main__":
    run()
