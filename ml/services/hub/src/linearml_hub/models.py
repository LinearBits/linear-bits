"""Normalized contracts exposed by the hub API."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, Literal

from linearml_core.contracts import ServiceEndpoint
from pydantic import BaseModel, Field, field_validator


def utc_now() -> datetime:
    return datetime.now(UTC)


class CatalogItem(BaseModel):
    id: str
    name: str
    version: str | None = None
    kind: str = "model"
    status: str = "available"
    metrics: dict[str, Any] = Field(default_factory=dict)


class ServiceDefinition(BaseModel):
    id: str
    name: str
    application: str
    description: str
    probe_url: str = Field(exclude=True)
    api_key: str | None = Field(default=None, exclude=True)
    public_url: str
    docs_path: str = "/docs"
    readiness_path: str = "/readyz"
    manifest_path: str = "/manifest"
    catalog_adapter: str
    catalog_paths: dict[str, str] = Field(default_factory=dict)
    owner: str = "LinearBits ML"
    capabilities: list[str] = Field(default_factory=list)
    source_url: str | None = None

    @field_validator("probe_url", "public_url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        normalized = value.strip().rstrip("/")
        if not normalized.startswith(("http://", "https://")):
            raise ValueError("service URLs must use http or https")
        return normalized

    @property
    def docs_url(self) -> str:
        return f"{self.public_url}{self.docs_path}"


class ToolDefinition(BaseModel):
    id: str
    name: str
    description: str
    url: str
    category: str
    source_url: str

    @field_validator("url", "source_url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        normalized = value.strip().rstrip("/")
        if not normalized.startswith(("http://", "https://")):
            raise ValueError("tool URLs must use http or https")
        return normalized


class ServiceSnapshot(BaseModel):
    id: str
    name: str
    application: str
    description: str
    base_url: str
    docs_url: str
    manifest_url: str
    source_url: str | None = None
    owner: str
    capabilities: list[str]
    status: Literal["ready", "degraded", "offline"]
    reachable: bool
    ready: bool
    latency_ms: float | None = None
    last_checked: datetime = Field(default_factory=utc_now)
    version: str | None = None
    manifest_status: Literal["available", "invalid", "unavailable"] = "unavailable"
    manifest_schema_version: str | None = None
    endpoints: list[ServiceEndpoint] = Field(default_factory=list)
    message: str | None = None
    catalog_count: int = 0
    catalog: list[CatalogItem] = Field(default_factory=list)


class HubSummary(BaseModel):
    total_services: int
    ready_services: int
    degraded_services: int
    offline_services: int
    total_models: int
    total_capabilities: int


class HubOverview(BaseModel):
    generated_at: datetime = Field(default_factory=utc_now)
    environment: str
    summary: HubSummary
    services: list[ServiceSnapshot]
    tools: list[ToolDefinition]
