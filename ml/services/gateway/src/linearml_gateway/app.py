"""Unified FastAPI gateway for explicitly enabled LinearBits ML services."""

from __future__ import annotations

import asyncio
import importlib
import logging
import os
import time
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from linearml_core.middleware import RequestIdMiddleware
from linearml_core.openapi import docs_urls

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
    explicit = os.environ.get("LINEAR_ML_ENVIRONMENT", "").strip()
    if explicit:
        return explicit
    for var in (
        "APP_ENV",
        "GO_ENV",
        "ENVIRONMENT",
        "RAILWAY_ENVIRONMENT_NAME",
        "RAILWAY_ENVIRONMENT",
    ):
        val = os.environ.get(var, "").strip()
        if val.lower() in {"prod", "production"}:
            return "production"
    return "development"


def create_app() -> FastAPI:
    service_names = [
        name.strip()
        for name in os.environ.get("LINEAR_ML_GATEWAY_SERVICES", "pad,resume").split(",")
        if name.strip()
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

    app = FastAPI(
        title="LinearBits ML Gateway",
        version=__version__,
        lifespan=lifespan,
        **docs_urls(_effective_environment()),
    )
    app.add_middleware(RequestIdMiddleware)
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
    readyz_cache: dict[str, object] = {"expires": 0.0, "status": 503, "content": None}

    @app.get("/readyz")
    async def readyz() -> JSONResponse:
        now = time.monotonic()
        cached_content = readyz_cache["content"]
        if cached_content is not None and now < float(readyz_cache["expires"]):
            return JSONResponse(status_code=int(readyz_cache["status"]), content=cached_content)
        async with readyz_lock:
            now = time.monotonic()
            cached_content = readyz_cache["content"]
            if cached_content is not None and now < float(readyz_cache["expires"]):
                return JSONResponse(status_code=int(readyz_cache["status"]), content=cached_content)
            services = dict(
                await asyncio.gather(*(probe(name, child) for name, child in mounted.items()))
            )
            ready = all(status["ready"] for status in services.values())
            status_code = 200 if ready else 503
            content = {
                "ok": ready,
                "ready": ready,
                "service": "linearml-gateway",
                "degraded": any(status["degraded"] for status in services.values()),
                "services": services,
            }
            readyz_cache["expires"] = time.monotonic() + _READYZ_CACHE_TTL_SECONDS
            readyz_cache["status"] = status_code
            readyz_cache["content"] = content
            return JSONResponse(status_code=status_code, content=content)

    return app
