"""Model-free anomaly operations."""

import numbers
from datetime import date
from typing import Any, cast

import numpy as np

from linearml_pad.anomaly.detector import detect

MIN_POINTS = 14
MAX_POINTS = 1000
MAX_METRIC_LEN = 64
MAX_ABS_VALUE = 1e12
NAMED_SENSITIVITY = {"low": 0.25, "medium": 0.5, "high": 0.75}


def _series(payload: dict[str, Any]) -> tuple[list[str], np.ndarray, np.ndarray]:
    if "series" not in payload:
        raise ValueError("'series' is required")
    raw = payload["series"]
    if not isinstance(raw, list):
        raise ValueError(f"'series' must be a list, got {type(raw).__name__}")
    if not MIN_POINTS <= len(raw) <= MAX_POINTS:
        raise ValueError(
            f"'series' must have between {MIN_POINTS} and {MAX_POINTS} points, got {len(raw)}"
        )
    parsed: dict[date, float] = {}
    for i, point in enumerate(raw):
        field = f"series[{i}]"
        if not isinstance(point, dict):
            raise ValueError(f"'{field}' must be an object, got {type(point).__name__}")
        day_raw, value = point.get("date"), point.get("value")
        if not isinstance(day_raw, str) or len(day_raw) != 10:
            raise ValueError(f"'{field}.date' must be a YYYY-MM-DD string")
        try:
            day = date.fromisoformat(day_raw)
        except ValueError:
            raise ValueError(f"'{field}.date' is not a valid date: {day_raw!r}") from None
        if isinstance(value, bool) or not isinstance(value, numbers.Real):
            raise ValueError(f"'{field}.value' must be a number, got {type(value).__name__}")
        real_value = cast(int | float, value)
        # Compared before float(): a huge JSON integer would raise OverflowError there.
        if not abs(real_value) <= MAX_ABS_VALUE:
            raise ValueError(f"'{field}.value' must be finite with |value| <= {MAX_ABS_VALUE:g}")
        if day in parsed:
            raise ValueError(f"'{field}.date' duplicates {day_raw}")
        parsed[day] = float(real_value)
    days = sorted(parsed)
    values = np.array([parsed[d] for d in days], dtype=float)
    weekday = np.array([d.weekday() for d in days], dtype=np.int64)
    return [d.isoformat() for d in days], values, weekday


def _metric(payload: dict[str, Any]) -> str | None:
    value = payload.get("metric")
    if value is None:
        return None
    if not isinstance(value, str) or len(value) > MAX_METRIC_LEN:
        raise ValueError(f"'metric' must be a string of <= {MAX_METRIC_LEN} chars")
    return value


def _sensitivity(payload: dict[str, Any]) -> float | None:
    value = payload.get("sensitivity")
    if value is None:
        return None
    if isinstance(value, str):
        if value not in NAMED_SENSITIVITY:
            raise ValueError("'sensitivity' must be a number in [0, 1] or low/medium/high")
        return NAMED_SENSITIVITY[value]
    if isinstance(value, bool) or not isinstance(value, numbers.Real):
        raise ValueError(f"'sensitivity' must be a number, got {type(value).__name__}")
    real_value = cast(int | float, value)
    if not 0.0 <= real_value <= 1.0:
        raise ValueError(f"'sensitivity' must be within [0, 1], got {value}")
    return float(real_value)


class AnomalyPredictor:
    def __init__(self, default_sensitivity: float, per_metric: dict[str, float]) -> None:
        self._default = default_sensitivity
        self._per_metric = per_metric

    def predict(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("payload must be a JSON object")
        dates, values, weekday = _series(payload)
        metric = _metric(payload)
        sensitivity = _sensitivity(payload)
        if sensitivity is None:
            sensitivity = self._per_metric.get(metric or "", self._default)
        return detect(dates, values, weekday, sensitivity)
