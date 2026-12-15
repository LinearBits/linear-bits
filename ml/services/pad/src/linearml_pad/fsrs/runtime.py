"""Model-free fsrs operations."""

import math
from typing import Any

from linearml_pad.fsrs.algorithm import DEFAULT_W


def _rating(value: Any) -> int:
    try:
        rating = int(value)
    except (TypeError, ValueError, OverflowError):
        raise ValueError("review 'rating' must be an integer 1..4") from None
    if isinstance(value, bool) or (not isinstance(value, str) and value != rating):
        raise ValueError("review 'rating' must be an integer 1..4")
    if rating < 1 or rating > 4:
        raise ValueError("review 'rating' must be in 1..4")
    return rating


def _elapsed(value: Any) -> float:
    if value is None:
        return 0.0
    try:
        days = float(value)
    except (TypeError, ValueError, OverflowError):
        raise ValueError("review 'elapsed_days' must be numeric") from None
    if isinstance(value, bool) or not math.isfinite(days) or days < 0:
        raise ValueError("review 'elapsed_days' must be finite and nonnegative")
    return days


def _review_cards(payload: dict[str, Any]) -> tuple[list[list[tuple[float, int]]], int]:
    reviews = payload.get("reviews")
    if reviews is None:
        reviews = []
    if not isinstance(reviews, list):
        raise ValueError("'reviews' must be a list")

    cards: dict[str, list[tuple[float, int]]] = {}
    for i, rv in enumerate(reviews):
        if not isinstance(rv, dict):
            raise ValueError(f"review {i} must be an object")
        problem = str(rv.get("problem_id") or f"_{i}")
        cards.setdefault(problem, []).append(
            (_elapsed(rv.get("elapsed_days")), _rating(rv.get("rating")))
        )
    card_list = list(cards.values())
    scored = sum(max(0, len(c) - 1) for c in card_list)
    return card_list, scored


def default_prediction(payload: dict[str, Any]) -> dict[str, Any]:
    _, scored = _review_cards(payload)
    return {"w": list(DEFAULT_W), "requested_review_count": scored, "scope": "default"}
