from __future__ import annotations

from contextlib import asynccontextmanager

import pytest
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from linearml_gateway import app as gateway


def child_app(*, ready=True, degraded=False, lifecycle=None):
    @asynccontextmanager
    async def lifespan(_app):
        if lifecycle is not None:
            lifecycle.append("start")
        yield
        if lifecycle is not None:
            lifecycle.append("stop")

    app = FastAPI(lifespan=lifespan)

    @app.get("/healthz")
    def health():
        return {"ok": True}

    @app.get("/readyz")
    def readiness():
        return JSONResponse(
            {"ready": ready, "degraded": degraded}, status_code=200 if ready else 503
        )

    return app


def test_default_mounts_only_pad_and_runs_lifespans(monkeypatch):
    monkeypatch.delenv("LINEAR_ML_GATEWAY_SERVICES", raising=False)
    loaded = []
    lifecycle = []

    def load(target):
        loaded.append(target)
        return lambda: child_app(lifecycle=lifecycle)

    monkeypatch.setattr(gateway, "_load_factory", load)
    with TestClient(gateway.create_app()) as client:
        assert lifecycle == ["start"]
        assert client.get("/healthz").json()["services"] == ["pad"]
        ready = client.get("/readyz")
        assert ready.status_code == 200
        assert ready.json()["ready"] is True
        assert client.get("/pad/healthz").status_code == 200
        assert client.get("/resume/healthz").status_code == 404
        assert client.get("/voice/healthz").status_code == 404
    assert lifecycle == ["start", "stop"]
    assert loaded == [gateway._SERVICE_FACTORIES["pad"]]


def test_gateway_fails_readiness_when_any_enabled_model_service_is_unready(monkeypatch):
    monkeypatch.setenv("LINEAR_ML_GATEWAY_SERVICES", "pad,voice")
    monkeypatch.setattr(
        gateway,
        "_load_factory",
        lambda target: lambda: child_app(ready="voice" in target),
    )
    with TestClient(gateway.create_app()) as client:
        assert client.get("/healthz").status_code == 200
        response = client.get("/readyz")
        assert response.status_code == 503
        assert response.json()["services"]["pad"]["ready"] is False
        assert response.json()["services"]["voice"]["ready"] is True


def test_gateway_preserves_degraded_but_ready_status(monkeypatch):
    monkeypatch.setenv("LINEAR_ML_GATEWAY_SERVICES", "pad")
    monkeypatch.setattr(gateway, "_load_factory", lambda _: lambda: child_app(degraded=True))
    with TestClient(gateway.create_app()) as client:
        response = client.get("/readyz")
        assert response.status_code == 200
        assert response.json()["degraded"] is True


def test_effective_environment_fails_closed_on_hosted_prod(monkeypatch):
    for var in (
        "LINEAR_ML_ENVIRONMENT",
        "APP_ENV",
        "GO_ENV",
        "ENVIRONMENT",
        "RAILWAY_ENVIRONMENT_NAME",
        "RAILWAY_ENVIRONMENT",
    ):
        monkeypatch.delenv(var, raising=False)
    assert gateway._effective_environment() == "development"
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "production")
    assert gateway._effective_environment() == "production"
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "staging")
    assert gateway._effective_environment() == "staging"
    monkeypatch.setenv("LINEAR_ML_GATEWAY_SERVICES", "pad")
    monkeypatch.setattr(gateway, "_load_factory", lambda _: child_app)
    with TestClient(gateway.create_app()) as client:
        assert client.get("/docs").status_code == 404
        assert client.get("/openapi.json").status_code == 404


def test_readyz_caches_probes_briefly(monkeypatch):
    monkeypatch.setenv("LINEAR_ML_GATEWAY_SERVICES", "pad")
    calls = 0

    def load(_target):
        def factory():
            app = FastAPI()

            @app.get("/readyz")
            def readiness():
                nonlocal calls
                calls += 1
                return {"ready": True, "degraded": False}

            return app

        return factory

    monkeypatch.setattr(gateway, "_load_factory", load)
    with TestClient(gateway.create_app()) as client:
        assert client.get("/readyz").status_code == 200
        assert client.get("/readyz").status_code == 200
    assert calls == 1


@pytest.mark.parametrize("services", ["", "pad,pad", "pad,unknown", "pad,resume"])
def test_invalid_enabled_services_fail_closed(monkeypatch, services):
    monkeypatch.setenv("LINEAR_ML_GATEWAY_SERVICES", services)
    with pytest.raises(ValueError, match="unique supported"):
        gateway.create_app()


def test_explicit_optional_service_must_be_installed_and_configured(monkeypatch):
    monkeypatch.setenv("LINEAR_ML_GATEWAY_SERVICES", "pad,voice")

    def load(target):
        if "voice" in target:
            raise RuntimeError("optional service not configured")
        return child_app

    monkeypatch.setattr(gateway, "_load_factory", load)
    with pytest.raises(RuntimeError, match="not configured"):
        gateway.create_app()
