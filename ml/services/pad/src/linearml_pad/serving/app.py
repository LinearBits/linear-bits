"""HTTP service for deterministic Pad utilities."""

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException
from linearml_core.auth import is_production, make_api_key_dependency
from linearml_core.config import Settings, get_settings
from linearml_core.contracts import ServiceEndpoint, ServiceManifest
from linearml_core.errors import error_detail
from linearml_core.predict_workers import PredictWorkers
from linearml_core.serving import create_service_app

from linearml_pad import __version__
from linearml_pad.serving.deterministic import PREDICTORS, RETIRED, RetiredPrediction

SERVICE = "linearml-pad"
PREDICT_TIMEOUT_S = 60.0
logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    api_key = (settings.api_key or "").strip()
    workers = PredictWorkers(8)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        try:
            yield
        finally:
            workers.close()

    auth = [Depends(make_api_key_dependency(api_key))]
    capabilities = tuple(sorted(PREDICTORS))
    status = {
        "service": SERVICE,
        "mode": "deterministic",
        "trained": [],
        "capabilities": capabilities,
    }
    app = create_service_app(
        service=SERVICE,
        title=SERVICE,
        version=__version__,
        environment=settings.environment,
        api_key=api_key,
        api_key_env_name="LINEAR_ML_API_KEY",
        lifespan=lifespan,
        metrics_dependencies=auth if api_key else None,
        live=lambda: {"ok": True, **status},
        ready=lambda: {"ready": True, **status},
        manifest=ServiceManifest(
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
    from pydantic_settings import BaseSettings, SettingsConfigDict

    class _LogSettings(BaseSettings):
        model_config = SettingsConfigDict(extra="ignore")
        log_level: str = "info"

    settings = get_settings()
    uvicorn_kwargs: dict[str, Any] = {
        "host": settings.host,
        "port": settings.port,
        "log_level": _LogSettings().log_level.lower(),
        "timeout_graceful_shutdown": 20,
    }
    if is_production(settings.environment):
        uvicorn_kwargs["log_config"] = None
    uvicorn.run(create_app(settings), **uvicorn_kwargs)
