"""HTTP service for deterministic Pad utilities."""

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException
from linearml_core.auth import is_production, make_api_key_dependency, require_production_api_key
from linearml_core.config import Settings, get_settings
from linearml_core.contracts import ServiceEndpoint, ServiceManifest, add_manifest_route
from linearml_core.errors import error_detail
from linearml_core.logging import configure_json_logging
from linearml_core.metrics import add_metrics_route
from linearml_core.middleware import (
    DEFAULT_MAX_REQUEST_BYTES,
    BodySizeLimitMiddleware,
    RequestIdMiddleware,
)
from linearml_core.openapi import docs_urls
from linearml_core.predict_workers import PredictWorkers
from linearml_core.serving import add_health_routes, configure_error_monitoring

from linearml_pad import __version__
from linearml_pad.serving.deterministic import PREDICTORS, RETIRED, RetiredPrediction

SERVICE = "linearml-pad"
PREDICT_TIMEOUT_S = 60.0
logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    api_key = (settings.api_key or "").strip()
    require_production_api_key(settings.environment, api_key, env_name="LINEAR_ML_API_KEY")
    if is_production(settings.environment):
        configure_json_logging()
    configure_error_monitoring(service=SERVICE, environment=settings.environment)
    workers = PredictWorkers(8)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        try:
            yield
        finally:
            workers.close()

    app = FastAPI(
        title=SERVICE, version=__version__, lifespan=lifespan, **docs_urls(settings.environment)
    )
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=DEFAULT_MAX_REQUEST_BYTES)
    app.add_middleware(RequestIdMiddleware)
    auth = [Depends(make_api_key_dependency(api_key))]
    add_metrics_route(app, service=SERVICE, dependencies=auth if api_key else None)
    capabilities = tuple(sorted(PREDICTORS))
    status = {
        "service": SERVICE,
        "mode": "deterministic",
        "trained": [],
        "capabilities": capabilities,
    }
    add_health_routes(
        app,
        service=SERVICE,
        live=lambda: {"ok": True, **status},
        ready=lambda: {"ready": True, **status},
    )
    add_manifest_route(
        app,
        ServiceManifest(
            service=SERVICE,
            version=__version__,
            application="pad",
            description="Deterministic utilities for LinearBits learning and job tools.",
            owner="LinearBits",
            capabilities=capabilities,
            endpoints=(
                ServiceEndpoint(name="manifest", method="GET", path="/manifest"),
                ServiceEndpoint(name="liveness", method="GET", path="/healthz"),
                ServiceEndpoint(name="readiness", method="GET", path="/readyz"),
                ServiceEndpoint(name="models", method="GET", path="/models"),
                ServiceEndpoint(name="model", method="GET", path="/models/{module}"),
                ServiceEndpoint(name="predict", method="POST", path="/predict/{module}"),
            ),
        ),
    )

    def require_supported(module: str) -> None:
        if module in RETIRED:
            raise HTTPException(
                status_code=410,
                detail=error_detail("capability_retired", "This trained capability was retired."),
            )
        if module not in PREDICTORS:
            raise HTTPException(
                status_code=404, detail=error_detail("unknown_module", f"Unknown module '{module}'")
            )

    @app.get("/models", dependencies=auth)
    def models() -> list[dict[str, Any]]:
        return []

    @app.get("/models/{module}", dependencies=auth)
    def model_detail(module: str) -> None:
        require_supported(module)
        raise HTTPException(
            status_code=404,
            detail=error_detail("no_artifact", "This capability uses no trained model."),
        )

    @app.post("/predict/{module}", dependencies=auth)
    async def predict(module: str, payload: dict[str, Any]) -> dict[str, Any]:
        require_supported(module)
        try:
            return await workers.run(lambda: PREDICTORS[module](payload), timeout=PREDICT_TIMEOUT_S)
        except RetiredPrediction as exc:
            raise HTTPException(
                status_code=410, detail=error_detail("capability_retired", str(exc))
            ) from exc
        except TimeoutError as exc:
            logger.warning("predict timeout module=%s", module)
            raise HTTPException(
                status_code=504, detail=error_detail("predict_timeout", "predict timed out")
            ) from exc
        except ValueError as exc:
            raise HTTPException(
                status_code=422, detail=error_detail("invalid_payload", str(exc))
            ) from exc

    return app


def run() -> None:
    import uvicorn

    settings = get_settings()
    uvicorn.run(create_app(settings), host=settings.host, port=settings.port)
