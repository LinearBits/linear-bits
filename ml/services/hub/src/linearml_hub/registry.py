"""Manifest-driven service and open-source tool discovery."""

from __future__ import annotations

import os
import tomllib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from linearml_hub.models import ServiceDefinition, ToolDefinition


@dataclass(frozen=True)
class HubRegistry:
    services: tuple[ServiceDefinition, ...]
    tools: tuple[ToolDefinition, ...]


def _resolved_url(item: dict[str, Any], *, public: bool = False) -> str:
    env_field = "public_url_env" if public else "url_env"
    env_name = str(item.get(env_field, "")).strip()
    if env_name and os.getenv(env_name):
        return os.environ[env_name]
    if public:
        internal_env = str(item.get("url_env", "")).strip()
        if internal_env and os.getenv(internal_env) and not env_name:
            return os.environ[internal_env]
    return str(item["default_url"])


def _resolved_api_key(item: dict[str, Any]) -> str | None:
    env_names: list[str] = []
    single = str(item.get("api_key_env", "")).strip()
    if single:
        env_names.append(single)
    for raw_name in item.get("api_key_envs", ()):
        name = str(raw_name).strip()
        if name:
            env_names.append(name)
    for env_name in env_names:
        value = (os.getenv(env_name) or "").strip()
        if value:
            return value
    return None


def _ensure_unique(items: list[ServiceDefinition] | list[ToolDefinition], kind: str) -> None:
    ids = [item.id for item in items]
    duplicates = sorted({item_id for item_id in ids if ids.count(item_id) > 1})
    if duplicates:
        raise ValueError(f"duplicate {kind} ids: {', '.join(duplicates)}")


def load_registry(path: Path) -> HubRegistry:
    with path.open("rb") as handle:
        raw = tomllib.load(handle)

    services: list[ServiceDefinition] = []
    for item in raw.get("services", []):
        services.append(
            ServiceDefinition(
                id=item["id"],
                name=item["name"],
                application=item["application"],
                description=item["description"],
                probe_url=_resolved_url(item),
                api_key=_resolved_api_key(item),
                public_url=_resolved_url(item, public=True),
                docs_path=item.get("docs_path", "/docs"),
                readiness_path=item.get("readiness_path", "/readyz"),
                manifest_path=item.get("manifest_path", "/manifest"),
                catalog_adapter=item.get("catalog_adapter", "generic"),
                catalog_paths=item.get("catalog_paths", {}),
                owner=item.get("owner", "LinearBits ML"),
                capabilities=item.get("capabilities", []),
                source_url=item.get("source_url"),
            )
        )

    tools = [
        ToolDefinition(
            id=item["id"],
            name=item["name"],
            description=item["description"],
            url=_resolved_url(item),
            category=item["category"],
            source_url=item["source_url"],
        )
        for item in raw.get("tools", [])
    ]
    if not services:
        raise ValueError("hub manifest must register at least one service")
    _ensure_unique(services, "service")
    _ensure_unique(tools, "tool")
    return HubRegistry(services=tuple(services), tools=tuple(tools))
