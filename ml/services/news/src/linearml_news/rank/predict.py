"""Deterministic ranking for News candidates."""

from pathlib import Path
from typing import Any

import numpy as np

from linearml_news.rank.features import FEATURE_NAMES, candidate_features

HEURISTIC_POLICY = "news-rank-heuristic-v1"

# Deterministic fallback weights — mirror the Go blend so the heuristic ranker agrees with the
# in-backend ordering, plus modest salience boosts the Go blend does not yet apply.
# Normalized to sum to 1.0 so heuristic scores stay in a comparable [0, 1]-ish range.
_FALLBACK_WEIGHTS_RAW: dict[str, float] = {
    "affinity": 0.42,
    "embedding_sim": 0.30,
    "relation": 0.18,
    "popularity": 0.18,
    "importance": 0.12,
    "recency": 0.10,
    "sentiment_abs": 0.06,
    "social": 0.06,
}
_FALLBACK_SUM = sum(_FALLBACK_WEIGHTS_RAW.values()) or 1.0
_FALLBACK_WEIGHTS: dict[str, float] = {
    name: weight / _FALLBACK_SUM for name, weight in _FALLBACK_WEIGHTS_RAW.items()
}
_FALLBACK_VEC = np.array([_FALLBACK_WEIGHTS[name] for name in FEATURE_NAMES], dtype=float)

MAX_CANDIDATES = 512


def heuristic_scores(features: np.ndarray) -> np.ndarray:
    """Score a candidate matrix with the deployed deterministic heuristic."""
    matrix = np.asarray(features, dtype=float)
    if matrix.size == 0:
        return np.zeros(0, dtype=float)
    if matrix.ndim != 2 or matrix.shape[1] != len(FEATURE_NAMES):
        raise ValueError(f"expected candidate matrix with {len(FEATURE_NAMES)} features")
    return np.clip(matrix @ _FALLBACK_VEC, 0.0, 1.0)


class RankPredictor:
    policy = HEURISTIC_POLICY

    def predict(self, payload: dict[str, Any]) -> dict[str, Any]:
        request_id = payload.get("request_id")
        owner_id = payload.get("owner_id")
        for field_name, field_val in (("request_id", request_id), ("owner_id", owner_id)):
            if isinstance(field_val, str):
                try:
                    field_val.encode("utf-8")
                except UnicodeEncodeError:
                    raise ValueError(f"'{field_name}' must be valid Unicode") from None
        candidates = payload.get("candidates")
        if candidates is None:
            candidates = []
        if not isinstance(candidates, list):
            raise ValueError("'candidates' must be a list")
        if len(candidates) > MAX_CANDIDATES:
            raise ValueError(f"at most {MAX_CANDIDATES} candidates per request")
        if not candidates:
            return {
                "request_id": request_id,
                "owner_id": owner_id,
                "ranked": [],
                "policy": self.policy,
            }

        rows: list[list[float]] = []
        ids: list[str] = []
        for i, cand in enumerate(candidates):
            if not isinstance(cand, dict):
                raise ValueError(f"candidate {i} must be an object")
            rows.append(candidate_features(cand))
            story_id = str(cand.get("story_id") or "")
            # The id is echoed back; a lone surrogate would fail the response encode (500).
            try:
                story_id.encode("utf-8")
            except UnicodeEncodeError:
                raise ValueError(f"candidate {i} 'story_id' must be valid Unicode") from None
            ids.append(story_id)

        scores = heuristic_scores(np.asarray(rows, dtype=float))
        ordered = sorted(
            zip(ids, scores, strict=True),
            key=lambda row: float(row[1]),
            reverse=True,
        )
        ranked = [{"story_id": sid, "score": float(score)} for sid, score in ordered]
        return {
            "request_id": request_id,
            "owner_id": owner_id,
            "ranked": ranked,
            "policy": self.policy,
        }


def load_predictor(
    artifact_dir: Path | None = None,
    *,
    allow_unpromoted: bool = False,
) -> RankPredictor:
    """Construct the deterministic ranking policy without loading a model."""
    if artifact_dir is not None or allow_unpromoted:
        raise RuntimeError("Local ranking models have been retired")
    return RankPredictor()
