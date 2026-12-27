"""Serve personal study-slot recommendations.

Payload: ``{"timestamps": [ISO-8601...], "tz_offset_minutes"?: int}`` where the
offset is minutes to ADD to UTC to get the learner's local clock (UTC+02:00 ->
120, US Eastern winter -> -300). Naive timestamps are read as UTC. Events less
than 30 minutes apart merge into one session before counting.

Response: ``{"top_slots": [{"weekday": 0-6 (Mon=0), "hour": 0-23, "share"}] (3),
"reminder_hour_local": int | null, "confidence": 0..1}`` — ``share`` is the posterior
probability mass of the slot; ``confidence`` is the share of the estimate that
comes from the learner's own sessions (n / (n + alpha)).

Malformed payloads raise ``ValueError`` naming the field (HTTP 422 upstream).
"""

from datetime import UTC, datetime
from typing import Any

import numpy as np

from linearml_pad.study_time.slots import (
    N_SLOTS,
    SmoothingParams,
    posterior,
    sessionize,
    slot_counts,
    slot_of,
)

MAX_TIMESTAMPS = 2000
MAX_ISO_LEN = 64
MAX_TZ_OFFSET = 14 * 60
TOP_K = 3


def _parse_iso(value: Any, field: str) -> int:
    if not isinstance(value, str):
        raise ValueError(f"'{field}' must be an ISO-8601 string, got {type(value).__name__}")
    if not value or len(value) > MAX_ISO_LEN:
        raise ValueError(f"'{field}' must be a non-empty ISO-8601 string of <= {MAX_ISO_LEN} chars")
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=UTC)
        return int(parsed.timestamp())
    except (ValueError, OverflowError):
        raise ValueError(f"'{field}' is not a valid ISO-8601 timestamp: {value!r}") from None


def _timestamps(payload: dict[str, Any]) -> np.ndarray:
    if "timestamps" not in payload:
        raise ValueError("'timestamps' is required")
    raw = payload["timestamps"]
    if not isinstance(raw, list):
        raise ValueError(f"'timestamps' must be a list, got {type(raw).__name__}")
    if len(raw) > MAX_TIMESTAMPS:
        raise ValueError(f"'timestamps' has {len(raw)} items; the limit is {MAX_TIMESTAMPS}")
    return np.array([_parse_iso(v, f"timestamps[{i}]") for i, v in enumerate(raw)], dtype=np.int64)


def _tz_offset(payload: dict[str, Any]) -> int:
    value = payload.get("tz_offset_minutes")
    if value is None:
        return 0
    if isinstance(value, bool) or not isinstance(value, int | np.integer):
        raise ValueError(f"'tz_offset_minutes' must be an integer, got {type(value).__name__}")
    if abs(int(value)) > MAX_TZ_OFFSET:
        raise ValueError(f"'tz_offset_minutes' must be within +/-{MAX_TZ_OFFSET}, got {value}")
    return int(value)


class StudyTimePredictor:
    def __init__(self, prior: np.ndarray, params: SmoothingParams) -> None:
        self._prior = prior
        self._params = params

    def predict(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("payload must be a JSON object")
        stamps = _timestamps(payload)
        offset = _tz_offset(payload)

        sessions = sessionize(stamps)
        if sessions.size == 0:
            return {"top_slots": [], "reminder_hour_local": None, "confidence": 0.0}
        # Half-hour zones: bucket by the local hour, then rotate by whole hours.
        whole_hours, extra_minutes = divmod(offset, 60)
        counts = slot_counts(slot_of(sessions + extra_minutes * 60))
        probs = posterior(counts, self._prior, self._params)[0]

        local = np.zeros(N_SLOTS)
        for slot in range(N_SLOTS):
            local[(slot + whole_hours) % N_SLOTS] += probs[slot]
        order = np.argsort(-local, kind="stable")[:TOP_K]
        top_slots = [
            {"weekday": int(s // 24), "hour": int(s % 24), "share": round(float(local[s]), 6)}
            for s in order
        ]
        by_hour = local.reshape(7, 24).sum(axis=0)
        n = float(len(sessions))
        return {
            "top_slots": top_slots,
            "reminder_hour_local": int(np.argmax(by_hour)),
            "confidence": round(n / (n + self._params.alpha), 6),
        }
