"""CLI entry point for the unified LinearBits ML gateway."""

import os

import uvicorn


def main() -> None:
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8088"))
    log_level = os.environ.get("LOG_LEVEL", "info").lower()
    uvicorn.run(
        "linearml_gateway.app:create_app",
        factory=True,
        host=host,
        port=port,
        log_level=log_level,
    )


if __name__ == "__main__":
    main()
