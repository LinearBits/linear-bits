from __future__ import annotations

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from pydantic import BaseModel
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from linearml_core.auth import make_api_key_dependency
from linearml_core.contracts import ServiceEndpoint, ServiceManifest
from linearml_core.serving import create_service_app


class _HeaderMiddleware:
    def __init__(self, app: ASGIApp, *, header_name: bytes, header_value: bytes) -> None:
        self.app = app
        self.header_name = header_name
        self.header_value = header_value

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_header(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.append((self.header_name, self.header_value))
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_header)


@pytest.mark.parametrize("env", ["production", "staging"])
def test_factory_enforces_api_key_and_disables_docs_outside_dev(env: str) -> None:
    with pytest.raises(RuntimeError, match="TEST_API_KEY is required in production"):
        create_service_app(
            service="test-svc",
            title="Test",
            version="0.1.0",
            environment=env,
            api_key=None,
            api_key_env_name="TEST_API_KEY",
            configure_logging=False,
            configure_monitoring=False,
        )

    app = create_service_app(
        service="test-svc",
        title="Test",
        version="0.1.0",
        environment=env,
        api_key="secret",
        api_key_env_name="TEST_API_KEY",
        configure_logging=False,
        configure_monitoring=False,
    )
    with TestClient(app) as client:
        assert client.get("/docs").status_code == 404
        assert client.get("/openapi.json").status_code == 404


@pytest.mark.parametrize("env", ["development", "dev", "local", "test"])
def test_factory_allows_unset_key_in_dev_environments(env: str) -> None:
    app = create_service_app(
        service="test-svc",
        title="Test",
        version="0.1.0",
        environment=env,
        api_key=None,
        api_key_env_name="TEST_API_KEY",
        configure_logging=False,
        configure_monitoring=False,
    )
    with TestClient(app) as client:
        assert client.get("/healthz").status_code == 200
        assert client.get("/readyz").status_code == 200
        assert client.get("/docs").status_code == 200


def test_factory_middleware_order_validation_metrics_and_manifest() -> None:
    auth = [Depends(make_api_key_dependency("s3cret"))]
    manifest = ServiceManifest(
        service="test-svc",
        version="0.1.0",
        application="test",
        description="Test service.",
        owner="LinearBits",
        capabilities=("echo",),
        endpoints=(ServiceEndpoint(name="liveness", method="GET", path="/healthz"),),
    )
    app = create_service_app(
        service="test-svc",
        title="Test",
        version="0.1.0",
        environment="development",
        api_key="s3cret",
        api_key_env_name="TEST_API_KEY",
        configure_logging=False,
        configure_monitoring=False,
        max_request_bytes=64,
        extra_middlewares=(
            (
                _HeaderMiddleware,
                {"header_name": b"x-custom-sec", "header_value": b"enabled"},
            ),
        ),
        metrics_dependencies=auth,
        manifest=manifest,
    )

    class EchoPayload(BaseModel):
        text: str

    @app.post("/echo")
    def echo(payload: EchoPayload) -> dict[str, str]:
        return {"text": payload.text}

    with TestClient(app) as client:
        ok = client.get("/healthz")
        assert ok.status_code == 200
        assert ok.headers.get("X-Request-Id")
        assert ok.headers.get("X-Custom-Sec") == "enabled"

        too_big = client.post(
            "/echo",
            content=b"x" * 128,
            headers={"Content-Type": "application/json"},
        )
        assert too_big.status_code == 413
        assert too_big.headers.get("X-Request-Id")
        assert too_big.headers.get("X-Custom-Sec") == "enabled"

        surrogate = client.post(
            "/echo",
            content=b'{"text": "\\ud800"}',
            headers={"Content-Type": "application/json"},
        )
        assert surrogate.status_code == 422

        assert client.get("/metrics").status_code == 401
        metrics = client.get("/metrics", headers={"X-API-Key": "s3cret"})
        assert metrics.status_code == 200
        assert 'service="test-svc"' in metrics.text

        manifest_resp = client.get("/manifest")
        assert manifest_resp.status_code == 200
        assert manifest_resp.json()["service"] == "test-svc"
