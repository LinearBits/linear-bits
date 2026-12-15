"""Model-free plan pacing operations."""

import math
from datetime import UTC, date, datetime, timedelta
from typing import Any

from linearml_pad.plan_pacing.pacing import (
    eta_weeks,
    finish_weeks_quantiles,
    p_finish_within,
    posterior,
)

MAX_ITEMS = 2000
MAX_ISO_LEN = 64
AHEAD_P = 0.9
ON_TRACK_P = 0.5
MIN_YEAR, MAX_YEAR = 1970, 2200
MAX_ETA_DAYS = 3650  # ETAs beyond ten years are clamped (and reported as such by the date)


def _datetime(value: Any, field: str) -> datetime:
    if not isinstance(value, str):
        raise ValueError(f"'{field}' must be an ISO-8601 string, got {type(value).__name__}")
    if not value or len(value) > MAX_ISO_LEN:
        raise ValueError(f"'{field}' must be a non-empty ISO-8601 string of <= {MAX_ISO_LEN} chars")
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        raise ValueError(f"'{field}' is not a valid ISO-8601 timestamp: {value!r}") from None
    if not MIN_YEAR <= parsed.year <= MAX_YEAR:
        raise ValueError(f"'{field}' must be between {MIN_YEAR} and {MAX_YEAR}")
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def _date(payload: dict[str, Any], field: str) -> date | None:
    value = payload.get(field)
    if value is None:
        return None
    if not isinstance(value, str) or len(value) != 10:
        raise ValueError(f"'{field}' must be a YYYY-MM-DD string")
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        raise ValueError(f"'{field}' is not a valid YYYY-MM-DD date: {value!r}") from None
    if not MIN_YEAR <= parsed.year <= MAX_YEAR:
        raise ValueError(f"'{field}' must be between {MIN_YEAR} and {MAX_YEAR}")
    return parsed


def _total_items(payload: dict[str, Any]) -> int:
    if "total_items" not in payload:
        raise ValueError("'total_items' is required")
    value = payload["total_items"]
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"'total_items' must be an integer, got {type(value).__name__}")
    if not 1 <= value <= MAX_ITEMS:
        raise ValueError(f"'total_items' must be between 1 and {MAX_ITEMS}, got {value}")
    return value


def _completed(payload: dict[str, Any], total: int) -> list[datetime]:
    raw = payload.get("completed_at", [])
    if raw is None:
        raw = []
    if not isinstance(raw, list):
        raise ValueError(f"'completed_at' must be a list, got {type(raw).__name__}")
    if len(raw) > total:
        raise ValueError(f"'completed_at' has {len(raw)} entries but 'total_items' is {total}")
    return sorted(_datetime(v, f"completed_at[{i}]") for i, v in enumerate(raw))


def _iso_date(day: date) -> str:
    return day.isoformat()


class PlanPacingPredictor:
    def __init__(self, shape: float, rate: float) -> None:
        self._a = shape
        self._b = rate

    def predict(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("payload must be a JSON object")
        total = _total_items(payload)
        completed = _completed(payload, total)
        if "started_at" not in payload:
            raise ValueError("'started_at' is required")
        started = _datetime(payload["started_at"], "started_at")
        target = _date(payload, "target_date")
        today = _date(payload, "today") or datetime.now(UTC).date()

        now = datetime.combine(today + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
        completed = [stamp for stamp in completed if stamp < now]
        k = len(completed)
        remaining = total - k
        origin = min([started, *completed[:1]])
        forecast_start = max(today, origin.astimezone(UTC).date())
        exposure_days = max((now - origin).total_seconds() / 86400.0, 1.0)
        a_post, b_post = posterior(self._a, self._b, k, exposure_days / 7.0)
        items_per_week = round(a_post / b_post, 4)

        if remaining == 0:
            finished = completed[-1].astimezone(UTC).date()
            return {
                "items_per_week": items_per_week,
                "remaining": 0,
                "eta_date": _iso_date(finished),
                "eta_p10_date": _iso_date(finished),
                "eta_p90_date": _iso_date(finished),
                "p_on_track": None if target is None else (1.0 if finished <= target else 0.0),
                "status": "done",
            }

        weeks = [
            *finish_weeks_quantiles(a_post, b_post, remaining),
            eta_weeks(a_post, b_post, remaining),
        ]
        p10, p90, eta = (
            forecast_start + timedelta(days=min(math.ceil(w * 7.0), MAX_ETA_DAYS)) for w in weeks
        )
        p_on_track: float | None = None
        status = "unknown"
        if target is not None:
            days_left = (target - forecast_start).days
            p_on_track = round(p_finish_within(a_post, b_post, remaining, days_left / 7.0), 4)
            if p_on_track >= AHEAD_P:
                status = "ahead"
            elif p_on_track >= ON_TRACK_P:
                status = "on_track"
            else:
                status = "behind"
        return {
            "items_per_week": items_per_week,
            "remaining": remaining,
            "eta_date": _iso_date(eta),
            "eta_p10_date": _iso_date(p10),
            "eta_p90_date": _iso_date(p90),
            "p_on_track": p_on_track,
            "status": status,
        }
