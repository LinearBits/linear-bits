"""Hour-of-week slot math shared by training and serving (UTC frame, Monday 00:00 = slot 0)."""

from dataclasses import dataclass

import numpy as np

N_SLOTS = 168
SESSION_GAP_SECONDS = 30 * 60


@dataclass(frozen=True)
class SmoothingParams:
    alpha: float
    """Dirichlet strength of the population prior, in pseudo-sessions."""
    sigma: float
    """Circular Gaussian kernel width (hours) applied to a learner's own counts."""
    daily_weight: float
    """Share of a learner's counts re-spread over the same hour on every weekday."""


def sessionize(epoch_seconds: np.ndarray) -> np.ndarray:
    """Session start times: events closer than ``SESSION_GAP_SECONDS`` merge into one session."""
    ts = np.sort(np.asarray(epoch_seconds, dtype=np.int64))
    if ts.size == 0:
        return ts
    keep = np.concatenate([[True], np.diff(ts) > SESSION_GAP_SECONDS])
    return ts[keep]


def slot_of(epoch_seconds: np.ndarray) -> np.ndarray:
    """UTC hour-of-week slot (0..167). The Unix epoch fell on a Thursday (weekday 3)."""
    hours = np.asarray(epoch_seconds, dtype=np.int64) // 3600
    return ((hours + 3 * 24) % N_SLOTS).astype(np.int64)


def slot_counts(slots: np.ndarray) -> np.ndarray:
    return np.bincount(np.asarray(slots, dtype=np.int64), minlength=N_SLOTS).astype(float)


def _kernel(sigma: float) -> np.ndarray:
    if sigma <= 0:
        kernel = np.zeros(N_SLOTS)
        kernel[0] = 1.0
        return kernel
    offsets = np.minimum(np.arange(N_SLOTS), N_SLOTS - np.arange(N_SLOTS))
    kernel = np.exp(-0.5 * (offsets / sigma) ** 2)
    return kernel / kernel.sum()


def smooth_counts(counts: np.ndarray, sigma: float, daily_weight: float) -> np.ndarray:
    """Circularly blur counts over neighbouring hours, then mix in the hour-of-day profile.

    Both operations preserve the total mass, so ``n`` stays the learner's session count.
    Accepts a single 168-vector or a (users, 168) matrix.
    """
    counts = np.atleast_2d(np.asarray(counts, dtype=float))
    if sigma > 0:
        kernel_f = np.fft.rfft(_kernel(sigma))
        counts = np.fft.irfft(np.fft.rfft(counts, axis=1) * kernel_f, n=N_SLOTS, axis=1)
        counts = np.clip(counts, 0.0, None)
    if daily_weight > 0:
        by_hour = counts.reshape(-1, 7, 24).sum(axis=1) / 7.0
        counts = (1 - daily_weight) * counts + daily_weight * np.tile(by_hour, (1, 7))
    return counts


def posterior(counts: np.ndarray, prior: np.ndarray, params: SmoothingParams) -> np.ndarray:
    """Dirichlet posterior mean slot distribution(s) for learner count vector(s)."""
    smoothed = smooth_counts(counts, params.sigma, params.daily_weight)
    n = smoothed.sum(axis=1, keepdims=True)
    return (smoothed + params.alpha * prior[None, :]) / (n + params.alpha)
