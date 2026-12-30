"""Unified FastAPI gateway for explicitly enabled LinearBits ML services."""

from __future__ import annotations

import asyncio
import importlib
import logging
import time
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from linearml_core.config import resolve_environment
from linearml_core.serving import create_service_app
from pydantic_settings import BaseSettings, SettingsConfigDict

from linearml_gateway import __version__

logger = logging.getLogger(__name__)
_READYZ_CACHE_TTL_SECONDS = 2.0

_SERVICE_FACTORIES = {
    "pad": "linearml_pad.serving.app:create_app",
    "resume": "linearml_resume.api:create_app",
    "hub": "linearml_hub.app:create_app",
    "news": "linearml_news.serving.app:create_app",
    "voice": "linearml_voice.api:create_app",
}


def _load_factory(target: str):
    module_name, attr_name = target.split(":", 1)
    return getattr(importlib.import_module(module_name), attr_name)


def _effective_environment() -> str:
    return resolve_environment()


class _GatewaySettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="LINEAR_ML_GATEWAY_", extra="ignore")
    services: str = "pad,resume"


def create_app() -> FastAPI:
    service_names = [
        name.strip() for name in _GatewaySettings().services.split(",") if name.strip()
    ]
    if (
        not service_names
        or len(set(service_names)) != len(service_names)
        or any(name not in _SERVICE_FACTORIES for name in service_names)
    ):
        raise ValueError("LINEAR_ML_GATEWAY_SERVICES must name unique supported services")
    mounted = {name: _load_factory(_SERVICE_FACTORIES[name])() for name in service_names}

    probe_clients: dict[str, httpx.AsyncClient] = {}

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        async with AsyncExitStack() as stack:
            for name, sub_app in mounted.items():
                await stack.enter_async_context(sub_app.router.lifespan_context(sub_app))
                client = httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=sub_app),
                    base_url="http://ml-internal",
                )
                probe_clients[name] = await stack.enter_async_context(client)
            yield
        probe_clients.clear()

    app = create_service_app(
        service="linearml-gateway",
        title="LinearBits ML Gateway",
        version=__version__,
        environment=_effective_environment(),
        lifespan=lifespan,
        max_request_bytes=None,
        include_validation_handler=False,
        include_metrics=False,
        include_liveness=False,
        include_readiness=False,
    )
    for name, sub_app in mounted.items():
        app.mount(f"/{name}", sub_app)

    @app.get("/healthz")
    async def healthz() -> dict[str, object]:
        return {"ok": True, "service": "linearml-gateway", "services": service_names}

    async def probe(name: str, sub_app: FastAPI) -> tuple[str, dict[str, bool]]:
        try:
            client = probe_clients.get(name)
            if client is not None:
                response = await asyncio.wait_for(client.get("/readyz"), timeout=3)
            else:
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=sub_app),
                    base_url="http://ml-internal",
                ) as temp_client:
                    response = await asyncio.wait_for(temp_client.get("/readyz"), timeout=3)
            body = response.json()
            if isinstance(body.get("detail"), dict):
                body = body["detail"]
            ready = response.status_code == 200 and body.get("ready") is True
            return name, {"ready": ready, "degraded": bool(body.get("degraded", not ready))}
        except Exception as exc:
            logger.warning("gateway readiness probe failed for service %s: %s", name, exc)
            return name, {"ready": False, "degraded": True}

    readyz_lock = asyncio.Lock()
    readyz_expires = 0.0
    readyz_status = 503
    readyz_content: dict[str, object] | None = None

    @app.get("/readyz")
    async def readyz() -> JSONResponse:
        nonlocal readyz_expires, readyz_status, readyz_content
        now = time.monotonic()
        if readyz_content is not None and now < readyz_expires:
            return JSONResponse(status_code=readyz_status, content=readyz_content)
        async with readyz_lock:
            now = time.monotonic()
            if readyz_content is not None and now < readyz_expires:
                return JSONResponse(status_code=readyz_status, content=readyz_content)
            services = dict(
                await asyncio.gather(*(probe(name, child) for name, child in mounted.items()))
            )
            ready = all(status["ready"] for status in services.values())
            status_code = 200 if ready else 503
            content: dict[str, object] = {
                "ok": ready,
                "ready": ready,
                "service": "linearml-gateway",
                "degraded": any(status["degraded"] for status in services.values()),
                "services": services,
            }
            readyz_expires = time.monotonic() + _READYZ_CACHE_TTL_SECONDS
            readyz_status = status_code
            readyz_content = content
            return JSONResponse(status_code=status_code, content=content)

    return app
