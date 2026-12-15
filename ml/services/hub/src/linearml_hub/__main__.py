"""Command-line entry point for the hub service."""

import uvicorn

from linearml_hub.config import get_settings


def main() -> None:
    settings = get_settings()
    uvicorn.run(
        "linearml_hub.app:create_app",
        factory=True,
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
    )


if __name__ == "__main__":
    main()
