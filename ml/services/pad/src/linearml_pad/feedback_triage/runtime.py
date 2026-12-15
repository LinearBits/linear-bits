"""Artifact-free feedback triage rules."""

from collections.abc import Callable
from typing import Any

from linearml_pad.feedback_triage.rules import keyword_baseline, priority, urgent_terms

MAX_TEXT_BYTES = 64 * 1024

MAX_ITEMS = 200

MAX_ID_CHARS = 200


def _text(value: Any, field: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"'{field}' must be a string, got {type(value).__name__}")
    if len(value.encode("utf-8", "surrogatepass")) > MAX_TEXT_BYTES:
        raise ValueError(f"'{field}' must be at most {MAX_TEXT_BYTES} bytes")
    return value


def classify_rules(texts: list[str]) -> list[dict[str, Any]]:
    rows = []
    for text in texts:
        category = keyword_baseline(text)
        rows.append(
            {
                "category": category,
                "confidence": 0.0,
                "priority": priority(category, text),
                "top": [],
                "keywords": urgent_terms(text),
                "engine": "rules",
            }
        )
    return rows


def predict_payload(
    payload: dict[str, Any],
    evaluate: Callable[[list[str]], list[dict[str, Any]]],
) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("payload must be an object")
    has_text, has_items = "text" in payload, "items" in payload
    if has_text and has_items:
        raise ValueError("send either 'text' or 'items', not both")
    if has_text:
        return evaluate([_text(payload.get("text"), "text")])[0]
    if not has_items:
        raise ValueError("'text' or 'items' is required")
    items = payload.get("items")
    if not isinstance(items, list):
        raise ValueError(f"'items' must be a list, got {type(items).__name__}")
    if len(items) > MAX_ITEMS:
        raise ValueError(f"'items' must hold at most {MAX_ITEMS} entries, got {len(items)}")
    ids, texts = [], []
    for i, item in enumerate(items):
        if not isinstance(item, dict):
            raise ValueError(f"'items[{i}]' must be an object")
        item_id = item.get("id")
        if not isinstance(item_id, str) or not item_id or len(item_id) > MAX_ID_CHARS:
            raise ValueError(
                f"'items[{i}].id' must be a non-empty string of at most {MAX_ID_CHARS} chars"
            )
        # The id is echoed back; a lone surrogate would fail the response encode (500).
        try:
            item_id.encode("utf-8")
        except UnicodeEncodeError:
            raise ValueError(f"'items[{i}].id' must be valid Unicode") from None
        ids.append(item_id)
        texts.append(_text(item.get("text"), f"items[{i}].text"))
    results = evaluate(texts)
    return {"results": [{"id": i, **r} for i, r in zip(ids, results, strict=True)]}


def predict(payload: dict[str, Any]) -> dict[str, Any]:
    return predict_payload(payload, classify_rules)
