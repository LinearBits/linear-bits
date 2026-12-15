"""Gamma-Poisson pacing math.

A learner completes plan items as a Poisson process with weekly rate
``lambda ~ Gamma(shape=a, rate=b)`` (the population prior). After ``k`` items
in ``t`` weeks the posterior is ``Gamma(a + k, b + t)``. The time ``T`` to finish
``R`` more items satisfies ``T = G_R / lambda`` with ``G_R ~ Gamma(R, 1)``, so
``T * a' / (b' * R) ~ F(2R, 2a')`` — quantiles and on-track probabilities are
closed-form, no sampling. The point ETA is ``R`` items at the posterior-mean
pace ``a'/b'``; the predictive F quantiles give the p10/p90 band around it.
"""

import numpy as np
from scipy import optimize, special
from scipy.stats import f as f_distribution  # type: ignore[attr-defined]

DEFAULT_PRIOR = (2.0, 0.5)


def posterior(a: float, b: float, k: float, t_weeks: float) -> tuple[float, float]:
    return a + k, b + t_weeks


def eta_weeks(a_post: float, b_post: float, remaining: int) -> float:
    return remaining * b_post / a_post


def finish_weeks_quantiles(
    a_post: float, b_post: float, remaining: int, qs: tuple[float, ...] = (0.1, 0.9)
) -> list[float]:
    scale = b_post * remaining / a_post
    return [float(scale * f_distribution.ppf(q, 2 * remaining, 2 * a_post)) for q in qs]


def p_finish_within(a_post: float, b_post: float, remaining: int, weeks: float) -> float:
    if weeks <= 0:
        return 0.0
    scale = b_post * remaining / a_post
    return float(f_distribution.cdf(weeks / scale, 2 * remaining, 2 * a_post))


def _nb_negloglik(log_ab: np.ndarray, k: np.ndarray, t: np.ndarray) -> float:
    a, b = np.exp(log_ab)
    ll = (
        special.gammaln(a + k)
        - special.gammaln(a)
        - special.gammaln(k + 1)
        + a * np.log(b / (b + t))
        + k * np.log(t / (b + t))
    )
    return float(-ll.sum())


def fit_prior(k: np.ndarray, t_weeks: np.ndarray) -> tuple[float, float]:
    """Empirical-Bayes (a, b) by maximising the negative-binomial marginal likelihood."""
    k = np.asarray(k, dtype=float)
    t = np.asarray(t_weeks, dtype=float)
    mask = t > 0
    k, t = k[mask], t[mask]
    if len(k) < 3:
        return DEFAULT_PRIOR
    mean_rate = max(k.sum() / t.sum(), 1e-3)
    start = np.log([2.0, 2.0 / mean_rate])
    result = optimize.minimize(
        _nb_negloglik, start, args=(k, t), method="L-BFGS-B", bounds=[(-4.0, 6.0), (-8.0, 8.0)]
    )
    a, b = np.exp(result.x)
    return float(a), float(b)
