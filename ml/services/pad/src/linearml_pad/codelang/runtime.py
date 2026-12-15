"""Artifact-free codelang rules."""

from collections.abc import Callable
from typing import Any

from linearml_pad.codelang.rules import keyword_baseline

MAX_CODE_BYTES = 64 * 1024

MAX_SNIPPETS = 50


def _snippet(value: Any, field: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"'{field}' must be a string, got {type(value).__name__}")
    if not value.strip():
        raise ValueError(f"'{field}' must be a non-empty string")
    if len(value.encode("utf-8", "surrogatepass")) > MAX_CODE_BYTES:
        raise ValueError(f"'{field}' exceeds {MAX_CODE_BYTES} bytes")
    return value


def identify_rules(snippets: list[str]) -> list[dict[str, Any]]:
    return [
        {"lang": keyword_baseline(code), "confidence": 0.0, "top": [], "engine": "rules"}
        for code in snippets
    ]


def predict_payload(
    payload: dict[str, Any],
    evaluate: Callable[[list[str]], list[dict[str, Any]]],
) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("payload must be a JSON object")
    has_code, has_snippets = "code" in payload, "snippets" in payload
    if has_code and has_snippets:
        raise ValueError("provide either 'code' or 'snippets', not both")
    if has_snippets:
        snippets = payload["snippets"]
        if not isinstance(snippets, list):
            raise ValueError(f"'snippets' must be a list, got {type(snippets).__name__}")
        if len(snippets) > MAX_SNIPPETS:
            raise ValueError(f"'snippets' exceeds {MAX_SNIPPETS} items")
        clean = [_snippet(s, f"snippets[{i}]") for i, s in enumerate(snippets)]
        return {"results": evaluate(clean) if clean else []}
    if not has_code:
        raise ValueError("'code' (or 'snippets') is required")
    return evaluate([_snippet(payload["code"], "code")])[0]


def predict(payload: dict[str, Any]) -> dict[str, Any]:
    return predict_payload(payload, identify_rules)
