"""Concurrent service probing and cached fleet aggregation."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any, Literal, cast

import httpx
from linearml_core.contracts import ServiceManifest
from pydantic import ValidationError

from linearml_hub.adapters import normalize_catalog
from linearml_hub.models import HubOverview, HubSummary, ServiceDefinition, ServiceSnapshot
from linearml_hub.registry import HubRegistry

ManifestStatus = Literal["available", "invalid", "unavailable"]
ServiceStatus = Literal["ready", "degraded", "offline"]
logger = logging.getLogger(__name__)


def _json(response: httpx.Response) -> Any:
    try:
        return response.json()
    except ValueError:
        return None


def _message(payload: Any, fallback: str | None = None) -> str | None:
    if isinstance(payload, dict):
        detail = payload.get("detail")
        if isinstance(detail, str):
            return detail
        if isinstance(detail, dict):
            return str(detail.get("error") or detail.get("message") or fallback or "not ready")
        return str(payload.get("error") or payload.get("message") or fallback or "") or None
    return fallback


class HubControlPlane:
    def __init__(
        self,
        registry: HubRegistry,
        *,
        environment: str,
        timeout_seconds: float,
        cache_ttl_seconds: float,
        transport: httpx.AsyncBaseTransport | None = None,
        service_api_keys: Mapping[str, str] | None = None,
        default_api_key: str | None = None,
    ) -> None:
        self.registry = registry
        self.environment = environment
        self.cache_ttl_seconds = cache_ttl_seconds
        self._service_api_keys = {
            service_id: key.strip()
            for service_id, key in (service_api_keys or {}).items()
            if key and key.strip()
        }
        self._default_api_key = (default_api_key or "").strip() or None
        self.client = httpx.AsyncClient(
            timeout=httpx.Timeout(timeout_seconds),
            follow_redirects=False,
            transport=transport,
            headers={"user-agent": "linearml-hub/0.1"},
        )
        self._cached: HubOverview | None = None
        self._cache_deadline = 0.0
        self._lock = asyncio.Lock()

    async def close(self) -> None:
        await self.client.aclose()

    @property
    def cached_overview(self) -> HubOverview | None:
        """Last successful fleet probe, if any (never blocks or re-probes)."""
        return self._cached

    def _catalog_headers(self, service: ServiceDefinition) -> dict[str, str]:
        api_key = (
            self._service_api_keys.get(service.id)
            or (service.api_key.strip() if service.api_key else None)
            or self._default_api_key
        )
        if not api_key:
            return {}
        return {
            "Authorization": f"Bearer {api_key}",
            "X-API-Key": api_key,
        }

    async def _fetch_catalogs(self, service: ServiceDefinition) -> dict[str, Any]:
        keys = list(service.catalog_paths)
        headers = self._catalog_headers(service)
        requests = [
            self.client.get(
                f"{service.probe_url}{service.catalog_paths[key]}",
                headers=headers,
            )
            for key in keys
        ]
        responses = await asyncio.gather(*requests, return_exceptions=True)
        payloads: dict[str, Any] = {}
        for key, response in zip(keys, responses, strict=True):
            if isinstance(response, httpx.Response) and response.is_success:
                payloads[key] = _json(response)
            else:
                reason = (
                    f"HTTP {response.status_code}"
                    if isinstance(response, httpx.Response)
                    else type(response).__name__
                )
                logger.warning(
                    "hub catalog %s unavailable for service %s (%s)", key, service.id, reason
                )
        return payloads

    async def _fetch_manifest(
        self, service: ServiceDefinition
    ) -> tuple[ServiceManifest | None, ManifestStatus]:
        try:
            response = await self.client.get(f"{service.probe_url}{service.manifest_path}")
        except (httpx.HTTPError, TimeoutError):
            return None, "unavailable"
        if not response.is_success:
            return None, "unavailable"
        try:
            return ServiceManifest.model_validate(_json(response)), "available"
        except ValidationError:
            return None, "invalid"

    async def probe(self, service: ServiceDefinition) -> ServiceSnapshot:
        started = time.perf_counter()
        try:
            response_result, manifest_result, catalogs = await asyncio.gather(
                self.client.get(f"{service.probe_url}{service.readiness_path}"),
                self._fetch_manifest(service),
                self._fetch_catalogs(service),
                return_exceptions=True,
            )
            if isinstance(response_result, BaseException):
                raise response_result
            response = response_result
            latency_ms = round((time.perf_counter() - started) * 1000, 1)
            payload = _json(response)
            reachable = True
            ready_value = payload.get("ready") if isinstance(payload, dict) else None
            ready = response.is_success and ready_value is True
            status: ServiceStatus = "ready" if ready else "degraded"
            if isinstance(catalogs, BaseException):
                catalogs = {}
            catalog = normalize_catalog(service.catalog_adapter, catalogs)
            manifest: ServiceManifest | None = None
            manifest_status: ManifestStatus = "unavailable"
            if not isinstance(manifest_result, BaseException):
                manifest, manifest_status = cast(
                    tuple[ServiceManifest | None, ManifestStatus], manifest_result
                )
            readiness_version = payload.get("version") if isinstance(payload, dict) else None
            version = manifest.version if manifest is not None else readiness_version
            capabilities = list(service.capabilities)
            if manifest is not None:
                capabilities = list(dict.fromkeys((*capabilities, *manifest.capabilities)))
            return ServiceSnapshot(
                id=service.id,
                name=service.name,
                application=service.application,
                description=service.description,
                base_url=service.public_url,
                docs_url=service.docs_url,
                manifest_url=f"{service.public_url}{service.manifest_path}",
                source_url=service.source_url,
                owner=service.owner,
                capabilities=capabilities,
                status=status,
                reachable=reachable,
                ready=ready,
                latency_ms=latency_ms,
                version=str(version) if version is not None else None,
                manifest_status=manifest_status,
                manifest_schema_version=(manifest.schema_version if manifest is not None else None),
                endpoints=list(manifest.endpoints) if manifest is not None else [],
                message=_message(payload, response.reason_phrase if not ready else None),
                catalog_count=len(catalog),
                catalog=catalog,
            )
        except (httpx.HTTPError, TimeoutError) as exc:
            logger.warning(
                "hub probe failed for service %s (%s)",
                service.id,
                type(exc).__name__,
            )
            return ServiceSnapshot(
                id=service.id,
                name=service.name,
                application=service.application,
                description=service.description,
                base_url=service.public_url,
                docs_url=service.docs_url,
                manifest_url=f"{service.public_url}{service.manifest_path}",
                source_url=service.source_url,
                owner=service.owner,
                capabilities=service.capabilities,
                status="offline",
                reachable=False,
                ready=False,
                latency_ms=round((time.perf_counter() - started) * 1000, 1),
                message="service unavailable",
            )

    async def overview(self, *, force: bool = False) -> HubOverview:
        now = time.monotonic()
        observed = self._cached
        if not force and observed is not None and now < self._cache_deadline:
            return observed
        async with self._lock:
            now = time.monotonic()
            if self._cached is not None and (
                self._cached is not observed or (not force and now < self._cache_deadline)
            ):
                return self._cached
            snapshots = await asyncio.gather(
                *(self.probe(service) for service in self.registry.services)
            )
            statuses = [snapshot.status for snapshot in snapshots]
            overview = HubOverview(
                generated_at=datetime.now(UTC),
                environment=self.environment,
                summary=HubSummary(
                    total_services=len(snapshots),
                    ready_services=statuses.count("ready"),
                    degraded_services=statuses.count("degraded"),
                    offline_services=statuses.count("offline"),
                    total_models=sum(snapshot.catalog_count for snapshot in snapshots),
                    total_capabilities=len(
                        {
                            capability
                            for snapshot in snapshots
                            for capability in snapshot.capabilities
                        }
                    ),
                ),
                services=list(snapshots),
                tools=list(self.registry.tools),
            )
            self._cached = overview
            self._cache_deadline = time.monotonic() + self.cache_ttl_seconds
            return overview
