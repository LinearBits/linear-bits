"""Shared FastAPI health routes and request error monitoring."""

import json
import logging
import os
from collections.abc import Callable
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import Response

logger = logging.getLogger(__name__)

# Default wall-clock budget for a single predict call (seconds).
DEFAULT_PREDICT_TIMEOUT_S = 60.0

# Sentry is process-wide; a test suite or a multi-app process must not re-init.
_error_monitoring_started = False


def configure_error_monitoring(*, service: str, environment: str) -> bool:
    """Start Sentry from ``SENTRY_DSN``. Returns whether reporting is on.

    Inert three separate ways, so this can land before a DSN exists and before
    ``sentry-sdk`` is in the lock: no DSN, no package, or a failed init each
    leave the service running exactly as it did before.
    """
    global _error_monitoring_started
    if _error_monitoring_started:
        return True
    dsn = os.environ.get("SENTRY_DSN", "").strip()
    if not dsn:
        return False
    try:
        import sentry_sdk
    except ImportError:
        logger.warning(
            "SENTRY_DSN is set but sentry-sdk is not installed; "
            "add sentry-sdk to packages/core/pyproject.toml to enable reporting"
        )
        return False
    try:
        sentry_sdk.init(
            dsn=dsn,
            environment=os.environ.get("SENTRY_ENVIRONMENT", "").strip() or environment,
            release=os.environ.get("SENTRY_RELEASE", "").strip() or None,
            # Predict payloads are learner content and the API key travels in a
            # header, so neither request bodies nor PII may leave the process.
            send_default_pii=False,
            max_request_body_size="never",
            traces_sample_rate=0.0,
        )
        sentry_sdk.set_tag("service", service)
    except Exception:
        # Monitoring must never be the reason a serving app fails to start.
        logger.exception("sentry init failed; error reporting stays off")
        return False
    _error_monitoring_started = True
    return True


def reset_error_monitoring_for_tests() -> None:
    """Clears the once-per-process latch above."""
    global _error_monitoring_started
    _error_monitoring_started = False


def add_validation_error_handler(app: FastAPI) -> FastAPI:
    """Answer 422 for every invalid body, in FastAPI's default shape.

    The default handler echoes the rejected input as UTF-8, so a lone surrogate
    in a JSON string turned the 422 into a 500. ASCII escapes cannot fail.
    """

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, error: RequestValidationError) -> Response:
        return Response(
            json.dumps({"detail": jsonable_encoder(error.errors())}),
            status_code=422,
            media_type="application/json",
        )

    return app


def add_liveness_route(
    app: FastAPI,
    *,
    service: str,
    live: Callable[[], dict[str, Any]] | None = None,
) -> FastAPI:
    """Register ``GET /healthz`` — pure liveness, always 200 while up.

    ``live()``, if given, returns the full response body (no dependency
    checks — liveness must never itself depend on anything that can be down).
    Default body is ``{"ok": True, "service": service}``.
    """

    @app.get("/healthz", tags=["meta"])
    def healthz() -> dict[str, Any]:
        return live() if live is not None else {"ok": True, "service": service}

    return app


def add_readiness_route(
    app: FastAPI,
    *,
    service: str,
    ready: Callable[[], bool | dict[str, Any]] | None = None,
) -> FastAPI:
    """Register ``GET /readyz`` — 503 until the service is ready to serve.

    ``ready()`` may return a bool, or a dict containing a ``"ready"`` key plus
    whatever extra detail should be echoed back (e.g. ``{"ready": True,
    "trained": [...]}``). Exceptions from ``ready()`` count as not-ready
    rather than crashing the route, so a flaky dependency check degrades to a
    failed healthcheck instead of a 500.
    """

    @app.get("/readyz", tags=["meta"])
    def readyz() -> dict[str, Any]:
        if ready is None:
            return {"ready": True, "service": service}
        try:
            result = ready()
        except Exception as exc:  # readiness probes must never crash the route
            logger.warning("readiness check failed for %s", service, exc_info=True)
            raise HTTPException(
                status_code=503,
                detail={"service": service, "error": "service readiness check failed"},
            ) from exc
        body = result if isinstance(result, dict) else {"ready": bool(result)}
        ok = body.get("ready", bool(result))
        if not ok:
            raise HTTPException(status_code=503, detail=body)
        return body

    return app


def add_health_routes(
    app: FastAPI,
    *,
    service: str,
    live: Callable[[], dict[str, Any]] | None = None,
    ready: Callable[[], bool | dict[str, Any]] | None = None,
) -> FastAPI:
    """Register both ``/healthz`` and ``/readyz`` — see the two route helpers."""
    add_liveness_route(app, service=service, live=live)
    add_readiness_route(app, service=service, ready=ready)
    return app
