"""Deterministic News sentiment compatibility response."""

from __future__ import annotations

import hashlib
import threading
from typing import Any, Protocol

MODEL_NAME = "lxyuan/distilbert-base-multilingual-cased-sentiments-student"
MODEL_VERSION = 3
LABELS = ("negative", "neutral", "positive")


class Scorer(Protocol):
    def __call__(self, texts: list[str]) -> list[dict[str, Any]]: ...


def neutral_scorer() -> Scorer:
    """Uniform-probability stub: no signal claimed, so confidence is 1/3."""

    def score(texts: list[str]) -> list[dict[str, Any]]:
        return [{"score": 0.0, "confidence": 1.0 / 3.0, "label": "neutral"} for _ in texts]

    return score


def hash_features(texts: list[str], dim: int = 64) -> Any:
    """Construct stable bag-of-tokens features using hash buckets."""
    import numpy as np

    x = np.zeros((len(texts), dim), dtype=np.float32)
    for i, text in enumerate(texts):
        for token in text.lower().split():
            digest = hashlib.md5(token.encode("utf-8"), usedforsecurity=False).hexdigest()
            bucket = int(digest, 16) % dim
            x[i, bucket] += 1.0
        norm = float(np.linalg.norm(x[i])) or 1.0
        x[i] /= norm
    return x


def real_scorer() -> Scorer:
    raise RuntimeError("Local sentiment models have been retired")


def model_name(engine: str) -> str:
    return MODEL_NAME if engine == "real" else f"{MODEL_NAME}+{engine}"


def model_version(engine: str) -> int:
    return MODEL_VERSION if engine == "real" else 0


_ENGINES: dict[str, Scorer] = {}
_ENGINES_LOCK = threading.Lock()


def get_scorer(engine: str) -> Scorer:
    if engine == "real":
        return real_scorer()
    if engine not in _ENGINES:
        with _ENGINES_LOCK:
            if engine not in _ENGINES:
                _ENGINES[engine] = neutral_scorer()
    return _ENGINES[engine]


def warm(engine: str) -> None:
    get_scorer(engine)


def ready(engine: str) -> bool:
    return engine != "real"


def score_texts(texts: list[str], *, engine: str) -> list[dict[str, Any]]:
    return get_scorer(engine)(texts)


def describe(engine: str) -> dict[str, object]:
    return {
        "module": "sentiment",
        "model": model_name(engine),
        "model_version": model_version(engine),
        "model_revision": None,
        "license": None,
        "commercial_use_allowed": None,
        "labels": list(LABELS),
        "engine": engine,
        "loaded": ready(engine),
        "source": None,
        "local_hf_artifact": None,
        "local_calibrate_artifact": None,
        "batch_size": None,
        "max_length": None,
    }
