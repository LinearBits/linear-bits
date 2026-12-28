from __future__ import annotations

import os
from typing import Any

import uvicorn
from linearml_core.auth import is_production

from linearml_resume.api import create_app
from linearml_resume.config import Settings

app = create_app()


def run() -> None:
    settings = Settings.from_env()
    uvicorn_kwargs: dict[str, Any] = {
        "host": settings.host,
        "port": settings.port,
        "log_level": os.environ.get("LOG_LEVEL", "info").lower(),
        "timeout_graceful_shutdown": 20,
    }
    if is_production(settings.environment):
        uvicorn_kwargs["log_config"] = None
    uvicorn.run(app, **uvicorn_kwargs)


if __name__ == "__main__":
    run()
