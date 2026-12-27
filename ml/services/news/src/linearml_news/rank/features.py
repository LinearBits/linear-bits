"""Feature vector for the news learn-to-rank candidate scorer.

A candidate is the per-request signal bundle the Go recommender already computes for a story
(news_reco.go: content/affinity, embedding-cosine, relation, popularity, importance, recency),
plus a couple of signals it does not yet blend directly (sentiment salience, social velocity).

FEATURE_NAMES is the model's input contract: order is load-bearing — never reorder or drop a
name without retraining, or the served weights land on the wrong columns.
"""

from typing import Any

FEATURE_NAMES: tuple[str, ...] = (
    "affinity",  # facet-affinity content match, 0..1
    "embedding_sim",  # taste-centroid cosine similarity, 0..1
    "relation",  # relation-graph similarity, 0..1
    "popularity",  # cross-owner popularity, 0..1
    "importance",  # story importance, 0..1
    "recency",  # freshness, 0..1
    "sentiment_abs",  # |sentiment| salience, 0..1 (callers pass the absolute value)
    "social",  # social velocity, 0..1
)


def _clamped(cand: dict[str, Any], key: str) -> float:
    """Read a feature as a float in [0, 1]; missing/garbage/out-of-range collapses safely."""
    raw = cand.get(key, 0.0)
    try:
        value = float(raw)
    except (TypeError, ValueError, OverflowError):
        return 0.0
    if value != value:  # NaN
        return 0.0
    if value < 0.0:
        return 0.0
    if value > 1.0:
        return 1.0
    return value


def candidate_features(cand: dict[str, Any]) -> list[float]:
    """Project one candidate object onto the fixed FEATURE_NAMES vector."""
    return [_clamped(cand, name) for name in FEATURE_NAMES]
