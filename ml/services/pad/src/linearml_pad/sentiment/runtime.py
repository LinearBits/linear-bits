"""Artifact-free sentiment rules."""

from collections.abc import Callable
from typing import Any

from linearml_pad.sentiment.lexicon import LABEL_MARGIN, lexicon_score

MAX_TEXT_BYTES = 64 * 1024

MAX_TEXTS = 200


def _text(value: Any, field: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"'{field}' must be a string, got {type(value).__name__}")
    if len(value.encode("utf-8")) > MAX_TEXT_BYTES:
        raise ValueError(f"'{field}' must be at most {MAX_TEXT_BYTES} bytes")
    return value


def score_lexicon(texts: list[str]) -> list[dict[str, Any]]:
    results = []
    for text in texts:
        score = lexicon_score(text)
        label = "positive" if score >= LABEL_MARGIN else "neutral"
        if score <= -LABEL_MARGIN:
            label = "negative"
        results.append({"label": label, "score": round(score, 6), "p": {}, "engine": "lexicon"})
    return results


def predict_payload(
    payload: dict[str, Any],
    evaluate: Callable[[list[str]], list[dict[str, Any]]],
) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("payload must be an object")
    has_text, has_texts = "text" in payload, "texts" in payload
    if has_text and has_texts:
        raise ValueError("send either 'text' or 'texts', not both")
    if has_text:
        return {"results": evaluate([_text(payload.get("text"), "text")])}
    if not has_texts:
        raise ValueError("'text' or 'texts' is required")
    texts = payload.get("texts")
    if not isinstance(texts, list):
        raise ValueError(f"'texts' must be a list, got {type(texts).__name__}")
    if len(texts) > MAX_TEXTS:
        raise ValueError(f"'texts' must hold at most {MAX_TEXTS} items, got {len(texts)}")
    return {"results": evaluate([_text(t, f"texts[{i}]") for i, t in enumerate(texts)])}


def predict(payload: dict[str, Any]) -> dict[str, Any]:
    return predict_payload(payload, score_lexicon)
