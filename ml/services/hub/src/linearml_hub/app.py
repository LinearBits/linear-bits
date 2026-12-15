"""FastAPI control plane and static operator console."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from linearml_core.auth import is_production, make_api_key_dependency, require_production_api_key
from linearml_core.contracts import ServiceEndpoint, ServiceManifest, add_manifest_route
from linearml_core.middleware import (
    DEFAULT_MAX_REQUEST_BYTES,
    BodySizeLimitMiddleware,
    RequestIdMiddleware,
)
from linearml_core.openapi import docs_urls
from linearml_core.serving import add_health_routes

from linearml_hub import __version__
from linearml_hub.config import HubSettings, get_settings
from linearml_hub.control_plane import HubControlPlane
from linearml_hub.models import HubOverview, ServiceSnapshot, ToolDefinition
from linearml_hub.observability import Metrics, ObservabilityMiddleware
from linearml_hub.registry import HubRegistry, load_registry

log = logging.getLogger("linearml_hub")


def create_app(
    settings: HubSettings | None = None,
    *,
    registry: HubRegistry | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    require_production_api_key(
        settings.environment, settings.api_key, env_name="LINEAR_ML_HUB__API_KEY"
    )
    production = is_production(settings.environment)
    is_placeholder_key = bool(
        settings.api_key and settings.api_key.strip().casefold().startswith("change-me")
    )
    if production and is_placeholder_key:
        raise RuntimeError("LINEAR_ML_HUB__API_KEY must not use a change-me placeholder")
    if not settings.api_key:
        log.warning(
            "LINEAR_ML_HUB__API_KEY unset — /api/v1/* and /metrics are UNAUTHENTICATED (dev only)"
        )
    elif is_placeholder_key:
        log.warning(
            "LINEAR_ML_HUB__API_KEY uses a change-me placeholder — replace before shared deploy"
        )
    require_api_key = make_api_key_dependency(settings.api_key)
    api_auth = [Depends(require_api_key)]
    registry = registry or load_registry(settings.manifest_path)
    metrics = Metrics()
    plane = HubControlPlane(
        registry,
        environment=settings.environment,
        timeout_seconds=settings.probe_timeout_seconds,
        cache_ttl_seconds=settings.cache_ttl_seconds,
        transport=transport,
        default_api_key=settings.downstream_api_key,
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await plane.close()

    app = FastAPI(
        title="LinearBits ML Hub",
        summary="One control plane for every LinearBits machine-learning service.",
        description=(
            "Manifest-driven discovery, normalized catalogs, fleet readiness, and open-source "
            "MLOps navigation without coupling application services together."
        ),
        version=__version__,
        lifespan=lifespan,
        **docs_urls(settings.environment),
    )
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=DEFAULT_MAX_REQUEST_BYTES)
    app.add_middleware(ObservabilityMiddleware, metrics=metrics)
    app.add_middleware(RequestIdMiddleware)
    app.state.control_plane = plane
    app.state.registry = registry

    def _ready() -> dict[str, object]:
        # Process readiness stays 200 when the hub registry loaded — k8s probes
        # must not fail when sibling services are down. Fleet status is advisory.
        cached = plane.cached_overview
        if cached is None:
            fleet_healthy = False
            degraded = True
        else:
            summary = cached.summary
            fleet_healthy = (
                summary.total_services > 0
                and summary.ready_services == summary.total_services
                and summary.degraded_services == 0
                and summary.offline_services == 0
            )
            degraded = not fleet_healthy
        return {
            "ready": bool(registry.services),
            "services": len(registry.services),
            "version": __version__,
            "fleet_healthy": fleet_healthy,
            "degraded": degraded,
        }

    add_health_routes(
        app,
        service="linearml-hub",
        live=lambda: {
            "ok": True,
            "service": "linearml-hub",
            "version": __version__,
            "environment": settings.environment,
        },
        ready=_ready,
    )
    add_manifest_route(
        app,
        ServiceManifest(
            service="linearml-hub",
            version=__version__,
            application="hub",
            description="Discovery and fleet control plane for LinearBits ML services.",
            owner="LinearBits",
            capabilities=(
                "fleet.discovery",
                "fleet.readiness",
                "model.catalog",
                "tool.launchpad",
                "prometheus.metrics",
            ),
            endpoints=(
                ServiceEndpoint(name="manifest", method="GET", path="/manifest"),
                ServiceEndpoint(name="liveness", method="GET", path="/healthz"),
                ServiceEndpoint(name="readiness", method="GET", path="/readyz"),
                ServiceEndpoint(name="overview", method="GET", path="/api/v1/overview"),
                ServiceEndpoint(name="services", method="GET", path="/api/v1/services"),
                ServiceEndpoint(name="catalog", method="GET", path="/api/v1/catalog"),
                ServiceEndpoint(name="tools", method="GET", path="/api/v1/tools"),
                ServiceEndpoint(name="metrics", method="GET", path="/metrics"),
            ),
        ),
    )

    @app.get(
        "/api/v1/overview",
        response_model=HubOverview,
        tags=["control-plane"],
        dependencies=api_auth,
    )
    async def overview(
        request: Request,
        refresh: bool = Query(default=False, description="Bypass the short fleet-status cache."),
    ) -> HubOverview:
        result = await request.app.state.control_plane.overview(force=refresh)
        metrics.update_fleet(result.services)
        return result

    @app.get(
        "/api/v1/services",
        response_model=list[ServiceSnapshot],
        tags=["control-plane"],
        dependencies=api_auth,
    )
    async def services(request: Request) -> list[ServiceSnapshot]:
        result = await request.app.state.control_plane.overview()
        metrics.update_fleet(result.services)
        return result.services

    @app.get("/api/v1/catalog", tags=["control-plane"], dependencies=api_auth)
    async def catalog(request: Request) -> dict[str, object]:
        result = await request.app.state.control_plane.overview()
        metrics.update_fleet(result.services)
        return {
            "generated_at": result.generated_at,
            "items": [
                {**item.model_dump(), "service_id": service.id, "application": service.application}
                for service in result.services
                for item in service.catalog
            ],
        }

    @app.get(
        "/api/v1/tools",
        response_model=list[ToolDefinition],
        tags=["control-plane"],
        dependencies=api_auth,
    )
    async def tools(request: Request) -> list[ToolDefinition]:
        return list(request.app.state.registry.tools)

    @app.get("/api/v1/model-zoo", include_in_schema=False, dependencies=api_auth)
    @app.get("/api/v1/training-jobs", include_in_schema=False, dependencies=api_auth)
    @app.get("/api/v1/train-status", include_in_schema=False, dependencies=api_auth)
    def retired_models() -> None:
        raise HTTPException(status_code=410, detail="Local model training has been retired")

    @app.get("/metrics", include_in_schema=False, dependencies=api_auth)
    async def prometheus_metrics() -> PlainTextResponse:
        return PlainTextResponse(metrics.render(), media_type="text/plain; version=0.0.4")

    static_dir = Path(__file__).with_name("static")
    app.mount("/static", StaticFiles(directory=static_dir), name="static")

    @app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
    async def console() -> FileResponse:
        return FileResponse(static_dir / "index.html")

    return app


def __getattr__(name: str) -> object:
    if name == "app":
        return create_app()
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
