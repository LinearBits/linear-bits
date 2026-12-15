"""Translate service-specific catalogs into the shared hub contract."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from linearml_hub.models import CatalogItem


def _text(value: Any, fallback: str) -> str:
    return str(value).strip() if value not in (None, "") else fallback


def _metrics(value: Any) -> dict[str, Any]:
    return dict(value) if isinstance(value, dict) else {}


def pad_catalog(payloads: dict[str, Any]) -> list[CatalogItem]:
    models = payloads.get("models")
    if not isinstance(models, list):
        return []
    catalog: list[CatalogItem] = []
    for raw in models:
        if not isinstance(raw, dict):
            continue
        module = _text(raw.get("module"), "unknown")
        metadata_raw = raw.get("metadata")
        metadata = metadata_raw if isinstance(metadata_raw, dict) else {}
        catalog.append(
            CatalogItem(
                id=f"pad:{module}",
                name=module.replace("_", " ").title(),
                version=_text(raw.get("version"), "unversioned"),
                kind="model",
                status="trained",
                metrics=_metrics(metadata.get("metrics")),
            )
        )
    return catalog


def erp_catalog(payloads: dict[str, Any]) -> list[CatalogItem]:
    payload = payloads.get("tasks")
    tasks = payload.get("tasks", []) if isinstance(payload, dict) else []
    if not isinstance(tasks, list):
        return []
    catalog: list[CatalogItem] = []
    for raw in tasks:
        if not isinstance(raw, dict):
            continue
        task_id = _text(raw.get("name") or raw.get("task") or raw.get("id"), "unknown")
        catalog.append(
            CatalogItem(
                id=f"erp:{task_id}",
                name=_text(raw.get("title"), task_id.replace(".", " / ").title()),
                version=_text(raw.get("version"), "managed"),
                kind=_text(raw.get("domain"), task_id.partition(".")[0]),
                status="registered",
                metrics=_metrics(raw.get("metrics")),
            )
        )
    return catalog


def resume_catalog(payloads: dict[str, Any]) -> list[CatalogItem]:
    payload = payloads.get("parsers")
    parsers = payload.get("parsers", []) if isinstance(payload, dict) else []
    if not isinstance(parsers, list):
        return []
    catalog: list[CatalogItem] = []
    for raw in parsers:
        if isinstance(raw, str):
            parser_id = raw
            name = raw
            metadata: dict[str, Any] = {}
        elif isinstance(raw, dict):
            parser_id = _text(raw.get("id") or raw.get("name"), "unknown")
            name = _text(raw.get("label") or raw.get("name"), parser_id)
            metadata = {
                key: raw[key] for key in ("available", "description", "provider") if key in raw
            }
        else:
            continue
        catalog.append(
            CatalogItem(
                id=f"resume:{parser_id}",
                name=name,
                version=None,
                kind="parser",
                status="available" if metadata.get("available", True) else "unavailable",
                metrics=metadata,
            )
        )
    return catalog


def news_catalog(payloads: dict[str, Any]) -> list[CatalogItem]:
    models = payloads.get("models")
    if not isinstance(models, list):
        return []
    catalog: list[CatalogItem] = []
    for raw in models:
        if not isinstance(raw, dict):
            continue
        module = _text(raw.get("module"), "unknown")
        metadata = {key: raw[key] for key in ("dim", "engine", "labels", "loaded") if key in raw}
        catalog.append(
            CatalogItem(
                id=f"news:{module}",
                name=_text(raw.get("model"), module.replace("_", " ").title()),
                version=_text(raw.get("model_version"), "unversioned"),
                kind=module,
                status="loaded" if raw.get("loaded", True) else "warming",
                metrics=metadata,
            )
        )
    return catalog


def generic_catalog(payloads: dict[str, Any]) -> list[CatalogItem]:
    for payload in payloads.values():
        if not isinstance(payload, list):
            continue
        result: list[CatalogItem] = []
        for index, raw in enumerate(payload):
            if not isinstance(raw, dict):
                continue
            item_id = _text(raw.get("id") or raw.get("name"), str(index))
            result.append(
                CatalogItem(
                    id=item_id,
                    name=_text(raw.get("name"), item_id),
                    version=str(raw["version"]) if raw.get("version") is not None else None,
                    kind=_text(raw.get("kind"), "model"),
                    status=_text(raw.get("status"), "available"),
                    metrics=_metrics(raw.get("metrics")),
                )
            )
        return result
    return []


ADAPTERS: dict[str, Callable[[dict[str, Any]], list[CatalogItem]]] = {
    "pad": pad_catalog,
    "erp": erp_catalog,
    "resume": resume_catalog,
    "news": news_catalog,
    "generic": generic_catalog,
}


def normalize_catalog(adapter: str, payloads: dict[str, Any]) -> list[CatalogItem]:
    try:
        normalize = ADAPTERS[adapter]
    except KeyError as exc:
        raise ValueError(f"unknown catalog adapter: {adapter}") from exc
    return normalize(payloads)
