"""Command-line entry point for the hub service."""

import uvicorn
from linearml_core.auth import is_production
from linearml_core.serving import UvicornOptions

from linearml_hub.config import get_settings


def main() -> None:
    settings = get_settings()
    uvicorn_kwargs: UvicornOptions = {
        "factory": True,
        "host": settings.host,
        "port": settings.port,
        "log_level": settings.log_level.lower(),
        "timeout_graceful_shutdown": 20,
    }
    if is_production(settings.environment):
        uvicorn_kwargs["log_config"] = None
    uvicorn.run("linearml_hub.app:create_app", **uvicorn_kwargs)


if __name__ == "__main__":
    main()
