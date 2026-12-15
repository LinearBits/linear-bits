"""Robust daily-series anomaly detector.

1. Non-negative series (counts) are variance-stabilised: ``log1p`` when the
   median day has >= ``LOG_MIN_MEDIAN`` events (weekly patterns and growth are
   multiplicative there), the Anscombe root ``2 sqrt(x + 3/8)`` for sparse
   series where Poisson noise dominates and a log would squash real spikes.
   Series with negatives stay on the raw scale.
2. Weekday seasonality = per-weekday median of (y - trend); trend = TRAILING
   ``TREND_WINDOW``-day median of the deseasonalised series, excluding today, so
   the latest point is judged only on its past (two refinement passes). The
   first days with too little history use the median of the opening window.
3. Robust z = residual / scale, scale = 1.4826 * MAD of residuals, floored for
   counts by the Poisson noise of the transform (about 1/sqrt(expected + 1) on
   log1p, 1 on the Anscombe root).
4. Level shifts: tabular CUSUM on clipped z (single spikes cannot trip it),
   confirmed by a 28-day median step that clears ``SHIFT_MIN_SCALES`` scales.
5. Trend: Theil-Sen slope of the deseasonalised series with a 90% interval.

Sensitivity s in [0, 1] maps to the z threshold ``6 - 4 s`` (0.5 -> 4.0).
"""

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from scipy.stats import theilslopes

TREND_WINDOW = 14
MIN_TREND_HISTORY = 7
MAD_TO_SD = 1.4826
CUSUM_CLIP = 3.0
CUSUM_K = 0.5
CUSUM_H = 6.0
SHIFT_WINDOW = 28
SHIFT_MIN_SIDE = 7
SHIFT_MIN_SCALES = 2.0
TREND_MIN_CHANGE = 0.1
LOG_MIN_MEDIAN = 20.0


def threshold_for(sensitivity: float) -> float:
    return 6.0 - 4.0 * float(np.clip(sensitivity, 0.0, 1.0))


@dataclass(frozen=True)
class Decomposition:
    transform: str
    """``log1p``, ``anscombe`` or ``identity``."""
    y: np.ndarray
    trend: np.ndarray
    seasonal: np.ndarray
    scale: np.ndarray
    z: np.ndarray

    @property
    def center(self) -> np.ndarray:
        return self.trend + self.seasonal

    def to_original(self, transformed: np.ndarray) -> np.ndarray:
        return _inverse(self.transform, transformed)


def _forward(transform: str, values: np.ndarray) -> np.ndarray:
    if transform == "log1p":
        return np.log1p(values)
    if transform == "anscombe":
        return 2.0 * np.sqrt(values + 0.375)
    return values.copy()


def _inverse(transform: str, y: np.ndarray) -> np.ndarray:
    if transform == "log1p":
        return np.clip(np.expm1(y), 0.0, None)
    if transform == "anscombe":
        return np.clip((np.clip(y, 0.0, None) / 2.0) ** 2 - 0.375, 0.0, None)
    return y


def _trailing_median(x: np.ndarray) -> np.ndarray:
    rolled = (
        pd.Series(x)
        .shift(1)
        .rolling(TREND_WINDOW, min_periods=MIN_TREND_HISTORY)
        .median()
        .to_numpy()
    )
    warm = float(np.median(x[: min(len(x), TREND_WINDOW)]))
    return np.where(np.isnan(rolled), warm, rolled)


def _seasonal(y: np.ndarray, trend: np.ndarray, weekday: np.ndarray) -> np.ndarray:
    detrended = y - trend
    by_day = np.zeros(7)
    for d in range(7):
        mask = weekday == d
        if mask.any():
            by_day[d] = float(np.median(detrended[mask]))
    by_day -= by_day.mean()
    return by_day[weekday]


def decompose(values: np.ndarray, weekday: np.ndarray) -> Decomposition:
    values = np.asarray(values, dtype=float)
    weekday = np.asarray(weekday, dtype=np.int64)
    if not (values >= 0).all():
        transform = "identity"
    elif float(np.median(values)) >= LOG_MIN_MEDIAN:
        transform = "log1p"
    else:
        transform = "anscombe"
    y = _forward(transform, values)

    trend = _trailing_median(y)
    seasonal = _seasonal(y, trend, weekday)
    for _ in range(2):
        trend = _trailing_median(y - seasonal)
        seasonal = _seasonal(y, trend, weekday)

    resid = y - trend - seasonal
    mad = MAD_TO_SD * float(np.median(np.abs(resid - np.median(resid))))
    if transform == "log1p":
        expected = _inverse(transform, trend + seasonal)
        scale = np.maximum(mad, 1.0 / np.sqrt(expected + 1.0))
    elif transform == "anscombe":
        scale = np.full(len(y), max(mad, 1.0))
    else:
        floor = 1e-6 * (1.0 + float(np.median(np.abs(y))))
        scale = np.full(len(y), max(mad, floor))
    return Decomposition(
        transform=transform,
        y=y,
        trend=trend,
        seasonal=seasonal,
        scale=scale,
        z=resid / scale,
    )


def level_shift(dec: Decomposition, values: np.ndarray) -> tuple[int, float] | None:
    """(index of the first post-shift day, delta in original units), or None."""
    n = len(dec.z)
    zc = np.clip(dec.z, -CUSUM_CLIP, CUSUM_CLIP)
    deseason = dec.y - dec.seasonal
    noise = float(np.median(dec.scale))
    candidates: list[int] = []
    pos = neg = 0.0
    pos_start = neg_start = 0
    for t in range(n):
        if pos == 0.0:
            pos_start = t
        if neg == 0.0:
            neg_start = t
        pos = max(0.0, pos + zc[t] - CUSUM_K)
        neg = max(0.0, neg - zc[t] - CUSUM_K)
        if pos > CUSUM_H:
            candidates.append(pos_start)
            pos = 0.0
        if neg > CUSUM_H:
            candidates.append(neg_start)
            neg = 0.0

    best: tuple[float, int] | None = None
    for cp in dict.fromkeys(candidates):
        if cp < SHIFT_MIN_SIDE or n - cp < SHIFT_MIN_SIDE:
            continue
        before = deseason[max(0, cp - SHIFT_WINDOW) : cp]
        after = deseason[cp : cp + SHIFT_WINDOW]
        step = abs(float(np.median(after) - np.median(before)))
        if step >= SHIFT_MIN_SCALES * noise and (best is None or step > best[0]):
            best = (step, cp)
    if best is None:
        return None
    cp = best[1]
    delta = float(
        np.median(values[cp : cp + SHIFT_WINDOW])
        - np.median(values[max(0, cp - SHIFT_WINDOW) : cp])
    )
    return cp, delta


def trend_direction(dec: Decomposition) -> str:
    deseason = dec.y - dec.seasonal
    n = len(deseason)
    if n < 3:
        return "flat"
    slope, _, lo, hi = theilslopes(deseason, np.arange(n), alpha=0.90)
    total = slope * (n - 1)
    noise = float(np.median(dec.scale))
    if dec.transform == "log1p":
        needed = max(TREND_MIN_CHANGE, 0.5 * noise)
    else:
        needed = max(TREND_MIN_CHANGE * abs(float(np.median(deseason))), 0.5 * noise)
    if lo > 0 and total >= needed:
        return "up"
    if hi < 0 and total <= -needed:
        return "down"
    return "flat"


def detect(dates: list[str], values: np.ndarray, weekday: np.ndarray, sensitivity: float):
    """Full detector output in the serving response shape (minus validation)."""
    values = np.asarray(values, dtype=float)
    dec = decompose(values, weekday)
    thr = threshold_for(sensitivity)
    expected = dec.to_original(dec.center)
    lower = dec.to_original(dec.center - thr * dec.scale)
    upper = dec.to_original(dec.center + thr * dec.scale)
    flagged = np.abs(dec.z) > thr

    points: list[dict[str, Any]] = []
    anomalies: list[dict[str, Any]] = []
    for i, day in enumerate(dates):
        z = round(float(dec.z[i]), 4) + 0.0  # + 0.0 folds -0.0 into 0.0
        points.append(
            {
                "date": day,
                "value": float(values[i]),
                "expected": round(float(expected[i]), 4),
                "lower": round(float(lower[i]), 4),
                "upper": round(float(upper[i]), 4),
                "z": z,
                "is_anomaly": bool(flagged[i]),
            }
        )
        if flagged[i]:
            anomalies.append(
                {
                    "date": day,
                    "value": float(values[i]),
                    "expected": round(float(expected[i]), 4),
                    "z": z,
                    "direction": "spike" if dec.z[i] > 0 else "drop",
                }
            )
    shift = level_shift(dec, values)
    return {
        "points": points,
        "anomalies": anomalies,
        "level_shift": None
        if shift is None
        else {"date": dates[shift[0]], "delta": round(shift[1], 4)},
        "trend": trend_direction(dec),
    }
