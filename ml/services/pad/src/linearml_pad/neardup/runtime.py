"""Artifact-free near-duplicate comparison inside one supplied batch."""

import math
import numbers
from typing import Any

import numpy as np

from linearml_pad.neardup.minhash import MinHasher, candidate_pairs

MAX_TEXT_BYTES = 64 * 1024

MAX_BATCH_BYTES = 8 * 1024 * 1024

MAX_TEXTS = 500

MAX_PAIRS = 20_000

_PAIR_CHUNK = 8_192


def _text(value: Any, field: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"'{field}' must be a string, got {type(value).__name__}")
    if len(value.encode("utf-8", "surrogatepass")) > MAX_TEXT_BYTES:
        raise ValueError(f"'{field}' must be at most {MAX_TEXT_BYTES} bytes")
    return value


def _threshold(payload: dict[str, Any], default: float) -> float:
    value = payload.get("threshold")
    if value is None:
        return default
    if isinstance(value, bool) or not isinstance(value, numbers.Real):
        raise ValueError(f"'threshold' must be a number, got {type(value).__name__}")
    try:
        value = float(value)
    except OverflowError:  # a JSON integer literal beyond float range
        value = math.inf
    if not math.isfinite(value) or not 0.0 <= value <= 1.0:
        raise ValueError("'threshold' must be between 0 and 1")
    return value


def _groups(n: int, ii: np.ndarray, jj: np.ndarray) -> list[list[int]]:
    parent = list(range(n))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b in zip(ii.tolist(), jj.tolist(), strict=True):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[max(ra, rb)] = min(ra, rb)
    comps: dict[int, list[int]] = {}
    for i in range(n):
        comps.setdefault(find(i), []).append(i)
    return sorted((m for m in comps.values() if len(m) > 1), key=lambda m: m[0])


def compare_batch(
    payload: dict[str, Any],
    hasher: MinHasher,
    permutations: tuple[np.ndarray, np.ndarray],
    default_threshold: float,
) -> dict[str, Any]:
    texts = payload.get("texts")
    if not isinstance(texts, list):
        raise ValueError(f"'texts' must be a list, got {type(texts).__name__}")
    if len(texts) > MAX_TEXTS:
        raise ValueError(f"'texts' must hold at most {MAX_TEXTS} items, got {len(texts)}")
    clean: list[str] = []
    total_bytes = 0
    for i, t in enumerate(texts):
        cleaned = _text(t, f"texts[{i}]")
        total_bytes += len(cleaned.encode("utf-8", "surrogatepass"))
        if total_bytes > MAX_BATCH_BYTES:
            raise ValueError(f"'texts' must total at most {MAX_BATCH_BYTES} bytes")
        clean.append(cleaned)
    threshold = _threshold(payload, default_threshold)
    sigs = hasher.signatures(clean, permutations)
    ii, jj = candidate_pairs(hasher, sigs)
    sims = np.empty(len(ii), dtype=float)
    for start in range(0, len(ii), _PAIR_CHUNK):
        a, b = ii[start : start + _PAIR_CHUNK], jj[start : start + _PAIR_CHUNK]
        sims[start : start + _PAIR_CHUNK] = (sigs[a] == sigs[b]).mean(axis=1)
    keep = sims >= threshold
    ii, jj, sims = ii[keep], jj[keep], sims[keep]
    groups = _groups(len(clean), ii, jj)
    truncated = len(ii) > MAX_PAIRS
    if truncated:
        top = np.lexsort((jj, ii, -sims))[:MAX_PAIRS]
        ii, jj, sims = ii[top], jj[top], sims[top]
    order = np.lexsort((jj, ii))
    result: dict[str, Any] = {
        "pairs": [
            {"a": int(ii[k]), "b": int(jj[k]), "similarity": round(float(sims[k]), 4)}
            for k in order
        ],
        "groups": groups,
    }
    if truncated:
        result["truncated"] = True
    return result


_DEFAULT_HASHER = MinHasher()
_DEFAULT_PERMUTATIONS = _DEFAULT_HASHER.permutations()


def predict(payload: dict[str, Any]) -> dict[str, Any]:
    return compare_batch(payload, _DEFAULT_HASHER, _DEFAULT_PERMUTATIONS, default_threshold=0.5)
