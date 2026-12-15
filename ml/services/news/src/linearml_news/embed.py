"""Deterministic News hash vectors with a distinct embedding identity."""

import functools
import hashlib
import re
import threading
from typing import Protocol

import numpy as np

MODEL_NAME = "paraphrase-multilingual-MiniLM-L12-v2"
MODEL_VERSION = 1
DIM = 384


class Embedder(Protocol):
    def __call__(self, texts: list[str]) -> np.ndarray: ...


_TOKEN_RE = re.compile(r"\w+", re.UNICODE)


@functools.lru_cache(maxsize=16384)
def _bucket(feature: str, dim: int) -> tuple[int, float]:
    value = int.from_bytes(hashlib.blake2b(feature.encode(), digest_size=8).digest(), "little")
    return value % dim, 1.0 if (value >> 63) & 1 else -1.0


def _normalize(emb: np.ndarray) -> np.ndarray:
    emb = np.asarray(emb, dtype=np.float32)
    norms = np.linalg.norm(emb, axis=1, keepdims=True)
    return np.divide(emb, norms, out=np.zeros_like(emb), where=norms > 0)


def hash_embedder(dim: int = DIM) -> Embedder:
    """Deterministic word 1/2-gram feature-hashing embedder (no optional deps)."""

    def embed(texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), dim), dtype=np.float32)
        for row, text in enumerate(texts):
            tokens = [t.lower() for t in _TOKEN_RE.findall(text)]
            if not tokens:
                continue
            vec = [0.0] * dim
            for t in tokens:
                idx, sign = _bucket(f"u:{t}", dim)
                vec[idx] += sign
            for i in range(len(tokens) - 1):
                idx, sign = _bucket(f"b:{tokens[i]} {tokens[i + 1]}", dim)
                vec[idx] += sign
            out[row] = vec
        return _normalize(out)

    return embed


def real_embedder() -> Embedder:
    raise RuntimeError("Local News embedding models have been retired")


def model_name(engine: str) -> str:
    return MODEL_NAME if engine == "real" else f"{MODEL_NAME}+{engine}"


def model_version(engine: str) -> int:
    return MODEL_VERSION if engine == "real" else 0


# engine name -> constructed embedder; the "real" entry holds the loaded model.
_ENGINES: dict[str, Embedder] = {}
_ENGINES_LOCK = threading.Lock()


def get_embedder(engine: str) -> Embedder:
    if engine == "real":
        return real_embedder()
    if engine not in _ENGINES:
        with _ENGINES_LOCK:
            if engine not in _ENGINES:
                _ENGINES[engine] = hash_embedder()
    return _ENGINES[engine]


def warm(engine: str) -> None:
    get_embedder(engine)


def ready(engine: str) -> bool:
    return engine != "real"


def embed_texts(texts: list[str], *, engine: str) -> np.ndarray:
    return get_embedder(engine)(texts)


def describe(engine: str) -> dict[str, object]:
    return {
        "module": "embed",
        "model": model_name(engine),
        "model_version": model_version(engine),
        "dim": DIM,
        "engine": engine,
        "loaded": ready(engine),
    }
