"""FSRS-6 memory model: forward simulation + log-loss objective for weight fitting.

This mirrors the 21-parameter FSRS-6 scheduler shipped by ``ts-fsrs`` (the client
scheduler in ``web/src/store/persistence/srs.ts``) so optimized weights
drop straight into ``fsrs({ w })``. Only the pieces needed to *score* a review
log are implemented: the power forgetting curve, difficulty/stability updates for
recall, lapse and same-day reviews, and a mean binary cross-entropy objective
over predicted recall. Fitting lives in ``train.py``.
"""

import math

import numpy as np

# ts-fsrs generatorParameters().w (FSRS-6 defaults) — the cohort/default prior.
DEFAULT_W: tuple[float, ...] = (
    0.212,
    1.2931,
    2.3065,
    8.2956,
    6.4133,
    0.8334,
    3.0194,
    0.001,
    1.8722,
    0.1666,
    0.796,
    1.4835,
    0.0614,
    0.2629,
    1.6483,
    0.6014,
    1.8729,
    0.5425,
    0.0912,
    0.0658,
    0.1542,
)

S_MIN = 0.001
S_MAX = 36500.0
D_MIN = 1.0
D_MAX = 10.0

# Bounds keep the fit near a plausible FSRS regime (approximately the official
# optimizer's clamp ranges) so a sparse/noisy log can't wander into nonsense.
BOUNDS: tuple[tuple[float, float], ...] = (
    (S_MIN, 100.0),
    (S_MIN, 100.0),
    (S_MIN, 100.0),
    (S_MIN, 100.0),
    (1.0, 10.0),
    (0.001, 4.0),
    (0.001, 4.0),
    (0.001, 0.75),
    (0.0, 4.5),
    (0.0, 0.8),
    (0.001, 3.5),
    (0.001, 5.0),
    (0.001, 0.25),
    (0.001, 0.9),
    (0.0, 4.0),
    (0.0, 1.0),
    (1.0, 6.0),
    (0.0, 2.0),
    (0.0, 2.0),
    (0.0, 0.8),
    (0.1, 0.8),
)

_EPS = 1e-6


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def forgetting_curve(elapsed_days: float, stability: float, decay: float) -> float:
    factor = 0.9 ** (1.0 / decay) - 1.0
    return float((1.0 + factor * elapsed_days / stability) ** decay)


def _init_stability(w, grade: int) -> float:
    return _clamp(w[grade - 1], S_MIN, S_MAX)


def _init_difficulty(w, grade: int) -> float:
    return _clamp(w[4] - math.exp(w[5] * (grade - 1)) + 1.0, D_MIN, D_MAX)


def _next_difficulty(w, d: float, grade: int) -> float:
    delta = -w[6] * (grade - 3)
    d_damped = d + delta * (10.0 - d) / 9.0
    d0_easy = _clamp(w[4] - math.exp(w[5] * 3) + 1.0, D_MIN, D_MAX)
    reverted = w[7] * d0_easy + (1.0 - w[7]) * d_damped
    return _clamp(reverted, D_MIN, D_MAX)


def _stability_after_recall(w, s: float, d: float, r: float, grade: int) -> float:
    hard_penalty = w[15] if grade == 2 else 1.0
    easy_bonus = w[16] if grade == 4 else 1.0
    growth = (
        math.exp(w[8])
        * (11.0 - d)
        * (s ** (-w[9]))
        * (math.exp((1.0 - r) * w[10]) - 1.0)
        * hard_penalty
        * easy_bonus
    )
    return _clamp(s * (1.0 + growth), S_MIN, S_MAX)


def _stability_after_lapse(w, s: float, d: float, r: float) -> float:
    s_forget = w[11] * (d ** (-w[12])) * (((s + 1.0) ** w[13]) - 1.0) * math.exp((1.0 - r) * w[14])
    return _clamp(min(s_forget, s), S_MIN, S_MAX)


def _stability_same_day(w, s: float, grade: int) -> float:
    s_new = s * math.exp(w[17] * (grade - 3 + w[18])) * (s ** (-w[19]))
    return _clamp(s_new, S_MIN, S_MAX)


def log_loss(w, cards: list[list[tuple[float, int]]]) -> float:
    """Mean BCE of predicted recall over every non-first review in every card.

    ``cards`` is a list of per-card review sequences, each a list of
    ``(elapsed_days, grade)`` ordered in time (grade 1=Again .. 4=Easy). The
    first review of a card seeds memory state and is not scored (no prior to
    predict from). Returns a large finite penalty on any numeric blow-up so the
    optimizer treats it as a bad region rather than crashing.
    """
    # SciPy's array is small, but indexing NumPy scalars inside every review is not.
    if isinstance(w, np.ndarray):
        w = w.tolist()
    decay = -w[20]
    if decay >= 0:
        return 1e6
    total = 0.0
    n = 0
    try:
        for reviews in cards:
            s: float | None = None
            d: float | None = None
            for elapsed, grade in reviews:
                if s is None or d is None:
                    s = _init_stability(w, grade)
                    d = _init_difficulty(w, grade)
                    continue
                r = 1.0 if elapsed <= 0 else forgetting_curve(elapsed, s, decay)
                r = min(1.0 - _EPS, max(_EPS, r))
                recalled = 1.0 if grade != 1 else 0.0
                total += -(recalled * math.log(r) + (1.0 - recalled) * math.log(1.0 - r))
                n += 1
                if elapsed <= 0:
                    s = _stability_same_day(w, s, grade)
                elif grade == 1:
                    s = _stability_after_lapse(w, s, d, r)
                else:
                    s = _stability_after_recall(w, s, d, r, grade)
                d = _next_difficulty(w, d, grade)
    except (ValueError, OverflowError, ZeroDivisionError):
        return 1e6
    if n == 0 or not math.isfinite(total):
        return 1e6
    return total / n


def to_cards(df) -> list[list[tuple[float, int]]]:
    """Group an ordered review frame into one sequence per learner and problem."""
    cards: dict[tuple[str, str], list[tuple[float, int]]] = {}
    for row in df.itertuples():
        key = (str(row.profile_id), str(row.problem_id))
        cards.setdefault(key, []).append((float(row.elapsed_days), int(row.rating)))
    return list(cards.values())


def scored_review_count(cards: list[list[tuple[float, int]]]) -> int:
    return sum(max(0, len(c) - 1) for c in cards)


def default_loss(cards: list[list[tuple[float, int]]]) -> float:
    return log_loss(np.asarray(DEFAULT_W, dtype=float), cards)
