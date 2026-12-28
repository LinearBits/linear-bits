"""CLI entry point for the unified LinearBits ML gateway."""

import os

import uvicorn
from linearml_core.auth import is_production
from linearml_core.config import resolve_environment
from linearml_core.serving import UvicornOptions


def main() -> None:
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT") or "8088")
    log_level = os.environ.get("LOG_LEVEL", "info").lower()
    uvicorn_kwargs: UvicornOptions = {
        "factory": True,
        "host": host,
        "port": port,
        "log_level": log_level,
        "limit_concurrency": int(os.environ.get("GATEWAY_LIMIT_CONCURRENCY", "128")),
        "timeout_keep_alive": int(os.environ.get("GATEWAY_TIMEOUT_KEEP_ALIVE", "15")),
        "timeout_graceful_shutdown": int(os.environ.get("GATEWAY_GRACEFUL_SHUTDOWN_SECONDS", "20")),
    }
    if is_production(resolve_environment()):
        uvicorn_kwargs["log_config"] = None
    uvicorn.run("linearml_gateway.app:create_app", **uvicorn_kwargs)


if __name__ == "__main__":
    main()
