"""Authenticated local Prefect server with explicit browser boundaries."""

from __future__ import annotations

import argparse
import os
from urllib.parse import urlsplit


def create_app():
    credential = os.environ.get("PREFECT_API_AUTH_STRING") or os.environ.get(
        "PREFECT_SERVER_API_AUTH_STRING"
    )
    if not credential or ":" not in credential or not all(credential.split(":", 1)):
        raise RuntimeError("Set PREFECT_API_AUTH_STRING to a nonempty user:password.")
    port = os.environ.get("PREFECT_SERVER_API_PORT", "4200")
    raw_origins = (
        os.environ.get("PREFECT_SERVER_API_CORS_ALLOWED_ORIGINS")
        or os.environ.get("PREFECT_SERVER_CORS_ALLOWED_ORIGINS")
        or f"http://127.0.0.1:{port},http://localhost:{port}"
    )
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
    raw_hosts = os.environ.get("LINEAR_ML_PREFECT_ALLOWED_HOSTS", "127.0.0.1,localhost,prefect")
    hosts = [host.strip() for host in raw_hosts.split(",") if host.strip()]
    if not origins or not hosts or any("*" in host or "/" in host for host in hosts):
        raise RuntimeError("Configure explicit Prefect server hostnames and UI origins.")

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

    uvicorn.run(create_app(), host=args.host, port=args.port)


if __name__ == "__main__":
    main()
