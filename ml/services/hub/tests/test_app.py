from __future__ import annotations

import asyncio
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from linearml_hub.app import create_app
from linearml_hub.config import HubSettings
from linearml_hub.control_plane import HubControlPlane
from linearml_hub.registry import load_registry

MANIFEST = Path(__file__).parents[1] / "src" / "linearml_hub" / "services.toml"


def _transport(request: httpx.Request) -> httpx.Response:
    host = request.url.host
    path = request.url.path
    if path == "/readyz":
        if host == "localhost" and request.url.port == 8091:
            return httpx.Response(503, json={"detail": {"ready": False, "message": "warming"}})
        return httpx.Response(200, json={"ready": True, "version": "1.2.3"})
    if path == "/manifest":
        port = request.url.port
        manifests = {
            8092: ("linearml-pad", "pad", ["roles", "skills"]),
            8093: ("linearml-erp", "erp", ["customer.churn", "forecasting.demand"]),
            8091: ("linearml-resume", "resume", ["resume.parse"]),
            8094: ("linearml-news", "news", ["embed", "sentiment"]),
            8095: (
                "linearml-voice",
                "voice-clone",
                ["voice.clone", "voice.dub.text", "voice.dub.audio"],
            ),
        }
        service, application, capabilities = manifests[port]
        return httpx.Response(
            200,
            json={
                "schema_version": "1.0",
                "service": service,
                "version": "9.1.0",
                "application": application,
                "description": f"{application} service",
                "owner": "LinearBits",
                "capabilities": capabilities,
                "endpoints": [{"name": "manifest", "method": "GET", "path": "/manifest"}],
            },
        )
    if path == "/models":
        if request.url.port == 8095:
            return httpx.Response(
                200,
                json=[
                    {
                        "id": "openvoice-v1-vits",
                        "name": "OpenVoice (VITS)",
                        "version": "0.27.5",
                        "kind": "voice-clone",
                        "status": "available",
                    }
                ],
            )
        if request.url.port == 8094:
            return httpx.Response(
                200,
                json=[
                    {
                        "module": "embed",
                        "model": "multilingual-mini-lm",
                        "model_version": 1,
                        "loaded": True,
                    },
                    {
                        "module": "sentiment",
                        "model": "multilingual-sentiment",
                        "model_version": 1,
                        "loaded": True,
                    },
                ],
            )
        return httpx.Response(200, json=[{"module": "roles", "version": "v1"}])
    if path == "/tasks":
        return httpx.Response(
            200,
            json={"tasks": [{"name": "customer.churn", "domain": "customer"}]},
        )
    if path == "/api/parsers":
        return httpx.Response(200, json={"parsers": [{"id": "spacy"}]})
    if path == "/api/formats":
        return httpx.Response(200, json={"formats": ["pdf"]})
    return httpx.Response(404)


def _client() -> TestClient:
    settings = HubSettings(manifest_path=MANIFEST, cache_ttl_seconds=60)
    return TestClient(create_app(settings, transport=httpx.MockTransport(_transport)))


def test_concurrent_operator_refreshes_share_the_same_fleet_probe() -> None:
    async def exercise() -> None:
        started = asyncio.Event()
        release = asyncio.Event()
        probes = 0

        async def transport(request: httpx.Request) -> httpx.Response:
            nonlocal probes
            if request.url.path == "/readyz":
                probes += 1
                started.set()
                await release.wait()
            return _transport(request)

        registry = load_registry(MANIFEST)
        fleet = HubControlPlane(
            registry,
            environment="test",
            timeout_seconds=2,
            cache_ttl_seconds=10,
            transport=httpx.MockTransport(transport),
        )
        try:
            first = asyncio.create_task(fleet.overview(force=True))
            await asyncio.wait_for(started.wait(), timeout=2)
            second = asyncio.create_task(fleet.overview(force=True))
            await asyncio.sleep(0)
            release.set()
            initial, concurrent = await asyncio.gather(first, second)
            assert initial is concurrent
            assert probes == len(registry.services)
            assert await fleet.overview(force=True) is not initial
            assert probes == 2 * len(registry.services)
        finally:
            release.set()
            await fleet.close()

    asyncio.run(exercise())


def test_hub_health_contract_and_console() -> None:
    with _client() as client:
        assert client.get("/healthz").json()["service"] == "linearml-hub"
        ready = client.get("/readyz").json()
        assert ready["services"] == 5
        assert ready["ready"] is True
        assert ready["fleet_healthy"] is False
        assert ready["degraded"] is True
        assert client.get("/manifest").json()["service"] == "linearml-hub"
        console = client.get("/")
        assert console.status_code == 200
        assert "text/html" in console.headers["content-type"]
        assert console.headers["x-content-type-options"] == "nosniff"
        assert client.head("/").status_code == 200


def test_overview_aggregates_services_concurrently_and_normalizes_catalogs() -> None:
    with _client() as client:
        response = client.get("/api/v1/overview")
        assert response.status_code == 200
        body = response.json()
        assert body["summary"] == {
            "total_services": 5,
            "ready_services": 4,
            "degraded_services": 1,
            "offline_services": 0,
            "total_models": 6,
            "total_capabilities": 37,
        }
        services = {service["id"]: service for service in body["services"]}
        assert services["pad"]["catalog"][0]["id"] == "pad:roles"
        assert services["pad"]["version"] == "9.1.0"
        assert services["pad"]["manifest_status"] == "available"
        assert services["pad"]["manifest_schema_version"] == "1.0"
        assert services["pad"]["manifest_url"] == "http://localhost:8092/manifest"
        assert services["pad"]["endpoints"][0]["name"] == "manifest"
        assert services["erp"]["catalog"][0]["id"] == "erp:customer.churn"
        assert services["news"]["catalog"][0]["id"] == "news:embed"
        assert services["resume"]["status"] == "degraded"
        assert services["resume"]["catalog"][0]["id"] == "resume:spacy"
        assert services["voice"]["catalog"][0]["id"] == "openvoice-v1-vits"


def test_catalog_tools_refresh_and_metrics_endpoints() -> None:
    with _client() as client:
        catalog = client.get("/api/v1/catalog").json()["items"]
        assert {item["application"] for item in catalog} == {
            "linear-pad",
            "LINEARBITS ERP",
            "Open News",
            "Resume Canvas",
            "Voice Clone",
        }
        assert client.get("/api/v1/tools").json()
        assert client.get("/api/v1/model-zoo").status_code == 410
        assert client.get("/api/v1/overview?refresh=true").status_code == 200
        metrics = client.get("/metrics").text
        assert "linearml_hub_http_requests_total" in metrics
        assert 'linearml_hub_service_ready{service="pad"} 1' in metrics
        assert "linearml_hub_http_request_duration_seconds_count" in metrics


def test_training_endpoints_are_retired() -> None:
    with _client() as client:
        assert client.get("/api/v1/training-jobs").status_code == 410
        assert client.get("/api/v1/train-status").status_code == 410
        caps = client.get("/manifest").json()["capabilities"]
        assert "training.jobs.catalog" not in caps
        assert "training.status" not in caps


def test_http_failure_is_reachable_but_degraded() -> None:
    def broken_service(_: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"error": "dependency unavailable"})

    settings = HubSettings(manifest_path=MANIFEST, cache_ttl_seconds=0)
    app = create_app(settings, transport=httpx.MockTransport(broken_service))
    with TestClient(app) as client:
        services = client.get("/api/v1/services").json()
        assert all(service["reachable"] is True for service in services)
        assert all(service["status"] == "degraded" for service in services)


def test_invalid_service_manifest_is_reported_without_hiding_readiness() -> None:
    def invalid_manifest(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/readyz":
            return httpx.Response(200, json={"ready": True})
        if request.url.path == "/manifest":
            return httpx.Response(200, json={"schema_version": "future"})
        return httpx.Response(404)

    settings = HubSettings(manifest_path=MANIFEST, cache_ttl_seconds=0)
    app = create_app(settings, transport=httpx.MockTransport(invalid_manifest))
    with TestClient(app) as client:
        services = client.get("/api/v1/services").json()
        assert all(service["status"] == "ready" for service in services)
        assert all(service["manifest_status"] == "invalid" for service in services)
        assert all(service["endpoints"] == [] for service in services)


@pytest.mark.parametrize("ready_payload", [{}, {"ready": None}, {"ready": "true"}, {"ready": 1}])
def test_readiness_requires_literal_true(ready_payload: dict[str, object]) -> None:
    def invalid_readiness(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/readyz":
            return httpx.Response(200, json=ready_payload)
        return httpx.Response(404)

    settings = HubSettings(manifest_path=MANIFEST, cache_ttl_seconds=0)
    app = create_app(settings, transport=httpx.MockTransport(invalid_readiness))
    with TestClient(app) as client:
        services = client.get("/api/v1/services").json()
        assert all(service["reachable"] is True for service in services)
        assert all(service["ready"] is False for service in services)
        assert all(service["status"] == "degraded" for service in services)


@pytest.mark.parametrize("api_key", ["change-me", "change-me-now", "CHANGE-ME"])
def test_production_rejects_placeholder_api_key(api_key: str) -> None:
    settings = HubSettings(
        environment="production",
        api_key=api_key,
        manifest_path=MANIFEST,
    )
    with pytest.raises(RuntimeError, match="must not use a change-me placeholder"):
        create_app(settings, transport=httpx.MockTransport(_transport))


def test_importing_hub_app_does_not_eagerly_instantiate_control_plane(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import importlib
    import sys

    monkeypatch.setenv("LINEAR_ML_ENVIRONMENT", "production")
    monkeypatch.delenv("LINEAR_ML_HUB__API_KEY", raising=False)
    monkeypatch.delitem(sys.modules, "linearml_hub.app", raising=False)

    module = importlib.import_module("linearml_hub.app")
    assert "app" not in module.__dict__


def test_observability_middleware_preserves_request_id_without_duplication() -> None:
    with _client() as client:
        response = client.get("/healthz", headers={"X-Request-Id": "trace-abc-123"})
        assert response.status_code == 200
        assert response.headers.get_list("x-request-id") == ["trace-abc-123"]


def test_control_plane_forwards_configured_downstream_api_key_headers_to_models(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LINEAR_ML_HUB__PAD_API_KEY", "pad-secret")
    monkeypatch.setenv("VOICE_ML_API_KEY", "voice-secret")
    monkeypatch.setenv("LINEAR_ML_API__API_KEY", "shared-secret")

    seen_auth: dict[tuple[int | None, str], tuple[str | None, str | None]] = {}

    def protected_transport(request: httpx.Request) -> httpx.Response:
        seen_auth[(request.url.port, request.url.path)] = (
            request.headers.get("authorization"),
            request.headers.get("x-api-key"),
        )
        if request.url.path == "/models":
            expected = {8092: "pad-secret", 8094: "shared-secret", 8095: "voice-secret"}[
                request.url.port or 0
            ]
            if request.headers.get("authorization") != f"Bearer {expected}":
                return httpx.Response(401, json={"detail": "unauthorized"})
        return _transport(request)

    settings = HubSettings(manifest_path=MANIFEST, cache_ttl_seconds=0)
    app = create_app(settings, transport=httpx.MockTransport(protected_transport))
    with TestClient(app) as client:
        body = client.get("/api/v1/overview").json()
        services = {service["id"]: service for service in body["services"]}
        assert services["pad"]["catalog_count"] == 1
        assert services["news"]["catalog_count"] == 2
        assert services["voice"]["catalog_count"] == 1
        # Public /readyz probes must not leak downstream API keys.
        assert seen_auth[(8092, "/readyz")] == (None, None)
        assert seen_auth[(8092, "/models")] == ("Bearer pad-secret", "pad-secret")
        assert seen_auth[(8095, "/models")] == ("Bearer voice-secret", "voice-secret")
        assert seen_auth[(8094, "/models")] == ("Bearer shared-secret", "shared-secret")


def test_failed_catalog_fetch_is_logged(caplog: pytest.LogCaptureFixture) -> None:
    def transport(request: httpx.Request) -> httpx.Response:
        if request.url.port == 8092 and request.url.path == "/models":
            return httpx.Response(401, json={"detail": "unauthorized"})
        return _transport(request)

    app = create_app(
        HubSettings(manifest_path=MANIFEST, cache_ttl_seconds=0),
        transport=httpx.MockTransport(transport),
    )
    with TestClient(app) as client, caplog.at_level("WARNING", logger="linearml_hub.control_plane"):
        assert client.get("/api/v1/overview").status_code == 200
    assert any("service pad (HTTP 401)" in record.getMessage() for record in caplog.records)
