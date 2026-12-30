"""Authenticated local Prefect server with explicit browser boundaries."""

from __future__ import annotations

import argparse
import os
import sys
from urllib.parse import urlsplit

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class _PrefectServerSettings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    auth_string: str = Field(
        default="",
        validation_alias=AliasChoices("PREFECT_API_AUTH_STRING", "PREFECT_SERVER_API_AUTH_STRING"),
    )
    port: str = Field(default="4200", validation_alias="PREFECT_SERVER_API_PORT")
    cors_allowed_origins: str = Field(
        default="",
        validation_alias=AliasChoices(
            "PREFECT_SERVER_API_CORS_ALLOWED_ORIGINS",
            "PREFECT_SERVER_CORS_ALLOWED_ORIGINS",
        ),
    )
    allowed_hosts: str = Field(
        default="127.0.0.1,localhost,prefect",
        validation_alias="LINEAR_ML_PREFECT_ALLOWED_HOSTS",
    )
    log_level: str = Field(default="info", validation_alias="LOG_LEVEL")


def create_app():
    cfg = _PrefectServerSettings()
    credential = cfg.auth_string
    if not credential or ":" not in credential or not all(credential.split(":", 1)):
        raise RuntimeError("Set PREFECT_API_AUTH_STRING to a nonempty user:password.")
    port = cfg.port
    raw_origins = cfg.cors_allowed_origins or f"http://127.0.0.1:{port},http://localhost:{port}"
    origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
    for origin in origins:
        parsed = urlsplit(origin)
        if (
            "*" in origin
            or parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.path
            or parsed.query
            or parsed.fragment
        ):
            raise RuntimeError("Configure explicit Prefect UI origins without paths or wildcards.")
    hosts = [host.strip() for host in cfg.allowed_hosts.split(",") if host.strip()]
    if not origins or not hosts or any("*" in host or "/" in host for host in hosts):
        raise RuntimeError("Configure explicit Prefect server hostnames and UI origins.")

    # Prefect reads these settings from process env during app creation.
    os.environ["PREFECT_SERVER_API_AUTH_STRING"] = credential
    os.environ["PREFECT_SERVER_API_CSRF_PROTECTION_ENABLED"] = "true"
    os.environ["PREFECT_SERVER_API_CORS_ALLOWED_ORIGINS"] = ",".join(origins)

    from prefect.server.api.server import create_app as create_prefect_app
    from starlette.middleware.trustedhost import TrustedHostMiddleware

    app = create_prefect_app()
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)
    return app


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4200)
    args = parser.parse_args()
    os.environ["PREFECT_SERVER_API_PORT"] = str(args.port)

    import uvicorn

    from linearml_core.auth import is_production
    from linearml_core.config import resolve_environment
    from linearml_core.logging import configure_json_logging
    from linearml_core.serving import UvicornOptions

    cfg = _PrefectServerSettings()
    uvicorn_kwargs: UvicornOptions = {
        "host": args.host,
        "port": args.port,
        "log_level": cfg.log_level.lower(),
        "timeout_graceful_shutdown": 20,
    }
    if is_production(resolve_environment()):
        configure_json_logging(str(uvicorn_kwargs["log_level"]), stream=sys.stderr)
        uvicorn_kwargs["log_config"] = None
    uvicorn.run(create_app(), **uvicorn_kwargs)


if __name__ == "__main__":
    main()
