"""Deterministic news features and durable impression logging."""

import logging
import math
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import Depends, FastAPI, HTTPException, status
from linearml_core.auth import is_production, make_api_key_dependency
from linearml_core.contracts import ServiceEndpoint, ServiceManifest
from linearml_core.predict_workers import PredictWorkers
from linearml_core.serving import create_service_app
from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from linearml_news import __version__, embed, sentiment
from linearml_news.config import NewsSettings, get_settings
from linearml_news.rank.features import FEATURE_NAMES
from linearml_news.rank.impressions import (
    FEATURE_SCHEMA_VERSION,
    ImpressionFeatureConflictError,
    ImpressionFeatureRecord,
    ImpressionFeatureStore,
    PostgresImpressionFeatureStore,
)
from linearml_news.rank.predict import HEURISTIC_POLICY, MAX_CANDIDATES, RankPredictor

log = logging.getLogger("linearml_news.serving")

MAX_TEXTS = 256
MAX_TEXT_CHARS = 2000
PREDICT_TIMEOUT_S = 60.0
PREDICT_CONCURRENCY = 4
IMPRESSION_TIMEOUT_S = 15.0
IMPRESSION_CONCURRENCY = 4
IMPRESSION_MAX_INFLIGHT = 8

Text = Annotated[str, StringConstraints(max_length=MAX_TEXT_CHARS)]
Identifier = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=256)]


class PredictRequest(BaseModel):
    texts: list[Text] = Field(min_length=1, max_length=MAX_TEXTS)


class RankRequest(BaseModel):
    """Learn-to-rank slate. Each candidate is a signal bundle (see rank.features.FEATURE_NAMES)."""

    request_id: Identifier | None = None
    owner_id: Identifier | None = None
    candidates: list[dict[str, Any]] = Field(default_factory=list, max_length=MAX_CANDIDATES)


_EXPECTED_FEATURE_NAMES = frozenset(FEATURE_NAMES)


class ImpressionFeature(BaseModel):
    """Per-impression feature vector for the Go → ML training join.

    Keys in ``features`` should match ``rank.features.FEATURE_NAMES``. The durable
    store belongs on the Postgres impression row keyed by ``request_id``.
    """

    request_id: Identifier
    owner_id: Identifier
    story_id: Identifier
    features: dict[str, float]
    occurred_at: datetime
    surface: Literal["foryou"] = "foryou"

    @field_validator("features")
    @classmethod
    def _exact_feature_schema(cls, features: dict[str, float]) -> dict[str, float]:
        actual = set(features)
        if actual != _EXPECTED_FEATURE_NAMES:
            missing = sorted(_EXPECTED_FEATURE_NAMES - actual)
            unknown = sorted(actual - _EXPECTED_FEATURE_NAMES)
            raise ValueError(
                f"features must exactly match schema; missing={missing}, unknown={unknown}"
            )
        normalized = {name: float(features[name]) for name in FEATURE_NAMES}
        if any(
            not math.isfinite(value) or value < 0.0 or value > 1.0 for value in normalized.values()
        ):
            raise ValueError("feature values must be finite numbers in [0, 1]")
        return normalized


class ImpressionFeatureBatch(BaseModel):
    impressions: list[ImpressionFeature] = Field(min_length=1, max_length=512)

    @model_validator(mode="after")
    def _unique_impression_identities(self) -> "ImpressionFeatureBatch":
        identities = [(row.request_id, row.owner_id, row.story_id) for row in self.impressions]
        if len(identities) != len(set(identities)):
            raise ValueError("impression identities must be unique within a batch")
        return self


def create_app(
    settings: NewsSettings | None = None,
    *,
    impression_store: ImpressionFeatureStore | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    engine = "hash"
    api_key = settings.api.api_key

    require_api_key = make_api_key_dependency(api_key)
    auth = [Depends(require_api_key)]
    metrics_deps = auth if (api_key or "").strip() else None
    predict_workers = PredictWorkers(PREDICT_CONCURRENCY)
    impression_workers = PredictWorkers(IMPRESSION_CONCURRENCY)
    impression_inflight = 0
    feature_store = impression_store
    owns_feature_store = False
    if feature_store is None and settings.database_url:
        feature_store = PostgresImpressionFeatureStore(
            settings.database_url,
            max_connections=IMPRESSION_CONCURRENCY,
        )
        owns_feature_store = True
    ranker = RankPredictor()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        try:
            yield
        finally:
            predict_workers.close()
            impression_workers.close()
            if owns_feature_store and feature_store is not None:
                close_store = getattr(feature_store, "close", None)
                if callable(close_store):
                    close_store()

    def _live() -> dict[str, Any]:
        return {
            "ok": True,
            "service": "linearml-news",
            "engine": engine,
            "embedding_engine": embed.model_name(engine),
            "degraded": settings.news_engine == "real",
        }

    def _ready() -> dict[str, Any]:
        return {
            "ready": True,
            "engine": engine,
            "embedding_engine": embed.model_name(engine),
            "degraded": settings.news_engine == "real",
            "modules": {"embed": True, "sentiment": True, "rank": True},
        }

    app = create_service_app(
        service="linearml-news",
        title="linear-ml (news)",
        version=__version__,
        environment=settings.environment,
        api_key=api_key,
        api_key_env_name="LINEAR_ML_API__API_KEY",
        lifespan=lifespan,
        max_request_bytes=2 * 1024 * 1024,
        metrics_dependencies=metrics_deps,
        live=_live,
        ready=_ready,
        manifest=ServiceManifest(
            service="linearml-news",
            version=__version__,
            application="news",
            description="Hash vectors, heuristic ranking, and impression logging for Open News.",
            owner="LinearBits",
            capabilities=("embed", "sentiment", "rank"),
            endpoints=(
                ServiceEndpoint(name="manifest", method="GET", path="/manifest"),
                ServiceEndpoint(name="liveness", method="GET", path="/healthz"),
                ServiceEndpoint(name="readiness", method="GET", path="/readyz"),
                ServiceEndpoint(name="models", method="GET", path="/models"),
                ServiceEndpoint(name="embed", method="POST", path="/predict/embed"),
                ServiceEndpoint(name="sentiment", method="POST", path="/predict/sentiment"),
                ServiceEndpoint(name="rank", method="POST", path="/predict/rank"),
                ServiceEndpoint(
                    name="impression-features",
                    method="POST",
                    path="/log/impression-features",
                ),
            ),
        ),
    )
    if not api_key:
        log.warning("LINEAR_ML_API__API_KEY unset — /predict/* are UNAUTHENTICATED (dev only)")

    @app.get("/models", dependencies=auth)
    def models() -> list[dict[str, Any]]:
        return [
            embed.describe(engine),
            sentiment.describe(engine),
            {
                "module": "rank",
                "model": "news-rank",
                "kind": "ranking",
                "policy": HEURISTIC_POLICY,
                "engine": "heuristic",
                "loaded": True,
            },
        ]

    @app.post("/predict/embed", dependencies=auth)
    async def predict_embed(req: PredictRequest) -> dict[str, Any]:
        def _run() -> dict[str, Any]:
            vectors = embed.embed_texts(req.texts, engine=engine)
            return {
                "model": embed.model_name(engine),
                "model_version": embed.model_version(engine),
                "dim": embed.DIM,
                "embeddings": vectors.tolist(),
            }

        try:
            return await predict_workers.run(_run, timeout=PREDICT_TIMEOUT_S)
        except TimeoutError as exc:
            raise HTTPException(status_code=504, detail="predict timed out") from exc

    @app.post("/predict/sentiment", dependencies=auth)
    async def predict_sentiment(req: PredictRequest) -> dict[str, Any]:
        def _run() -> dict[str, Any]:
            results = sentiment.score_texts(req.texts, engine=engine)
            return {
                "model": sentiment.model_name(engine),
                "model_version": sentiment.model_version(engine),
                "results": results,
            }

        try:
            return await predict_workers.run(_run, timeout=PREDICT_TIMEOUT_S)
        except TimeoutError as exc:
            raise HTTPException(status_code=504, detail="predict timed out") from exc

    @app.post("/predict/rank", dependencies=auth)
    async def predict_rank(req: RankRequest) -> dict[str, Any]:
        # ValueError from a malformed candidate → 422 (mirrors the pad recommend contract).
        def _run() -> dict[str, Any]:
            return ranker.predict(req.model_dump())

        try:
            return await predict_workers.run(_run, timeout=PREDICT_TIMEOUT_S)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
            ) from exc
        except TimeoutError as exc:
            raise HTTPException(status_code=504, detail="predict timed out") from exc

    @app.post(
        "/log/impression-features",
        dependencies=auth,
        status_code=status.HTTP_201_CREATED,
    )
    async def log_impression_features(req: ImpressionFeatureBatch) -> dict[str, Any]:
        """Acknowledge only after an atomic durable commit of the exact feature schema."""
        if feature_store is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "impression_feature_sink_unavailable",
                    "accepted": 0,
                    "persisted": False,
                    "feature_names": list(FEATURE_NAMES),
                },
            )
        records = [
            ImpressionFeatureRecord(
                request_id=row.request_id,
                owner_id=row.owner_id,
                story_id=row.story_id,
                occurred_at=row.occurred_at,
                surface=row.surface,
                features=row.features,
            )
            for row in req.impressions
        ]
        nonlocal impression_inflight
        if impression_inflight >= IMPRESSION_MAX_INFLIGHT:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "impression_feature_sink_busy",
                    "accepted": 0,
                    "persisted": False,
                },
            )
        impression_inflight += 1
        try:
            persisted = await impression_workers.run(
                lambda: feature_store.persist(records),
                timeout=IMPRESSION_TIMEOUT_S,
            )
        except TimeoutError as exc:
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail={
                    "code": "impression_feature_persist_timeout",
                    "accepted": 0,
                    "persisted": False,
                },
            ) from exc
        except ImpressionFeatureConflictError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "impression_feature_conflict",
                    "accepted": 0,
                    "persisted": False,
                },
            ) from exc
        except Exception as exc:
            log.exception("durable impression feature persistence failed")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "impression_feature_persist_failed",
                    "accepted": 0,
                    "persisted": False,
                },
            ) from exc
        finally:
            impression_inflight -= 1
        if persisted != len(records):
            log.error(
                "impression feature store returned a partial acknowledgement",
                extra={"expected": len(records), "persisted": persisted},
            )
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "impression_feature_persist_incomplete",
                    "accepted": 0,
                    "persisted": False,
                },
            )
        return {
            "accepted": persisted,
            "persisted": True,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "feature_names": list(FEATURE_NAMES),
        }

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
