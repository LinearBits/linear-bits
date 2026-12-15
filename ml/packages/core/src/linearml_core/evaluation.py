"""Evaluation utilities every module uses.

House rules (from the project plan):
- temporal data gets time-split holdouts, never random splits;
- every learned model reports against an interpretable baseline;
- binary classifiers report calibration, not just AUC.
"""

from collections.abc import Sequence
from itertools import pairwise
from typing import Any

import numpy as np
import pandas as pd


def time_split(
    df: pd.DataFrame, time_col: str, test_fraction: float = 0.2
) -> tuple[pd.DataFrame, pd.DataFrame]:
    if not 0 < test_fraction < 1:
        raise ValueError("test_fraction must be in (0, 1)")
    times = df[time_col]
    if not pd.api.types.is_numeric_dtype(times):
        times = pd.to_datetime(times, format="mixed", utc=True)
    order = times.reset_index(drop=True).sort_values(kind="stable").index
    ordered = df.iloc[order]
    cut = round(len(ordered) * (1 - test_fraction))
    cut = min(max(cut, 1), len(ordered) - 1)
    return ordered.iloc[:cut].copy(), ordered.iloc[cut:].copy()


def binary_metrics(y_true: np.ndarray, y_prob: np.ndarray) -> dict[str, Any]:
    from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

    y_true = np.asarray(y_true).astype(int)
    y_prob = np.asarray(y_prob, dtype=float)
    single_class = len(np.unique(y_true)) < 2
    return {
        "n": len(y_true),
        "positive_rate": float(y_true.mean()) if len(y_true) else 0.0,
        "roc_auc": None if single_class else float(roc_auc_score(y_true, y_prob)),
        "pr_auc": None if single_class else float(average_precision_score(y_true, y_prob)),
        "brier": float(brier_score_loss(y_true, y_prob)) if len(y_true) else None,
        "calibration": calibration_table(y_true, y_prob),
    }


def multiclass_metrics(
    y_true: Sequence[Any] | np.ndarray,
    y_pred: Sequence[Any] | np.ndarray,
    labels: list[str] | None = None,
) -> dict[str, Any]:
    from sklearn.metrics import accuracy_score, classification_report, f1_score

    report = classification_report(y_true, y_pred, labels=labels, output_dict=True, zero_division=0)
    f1_macro = f1_score(y_true, y_pred, labels=labels, average="macro", zero_division=0)
    return {
        "n": len(y_true),
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "f1_macro": float(f1_macro),
        "per_class": {
            k: {
                "precision": v["precision"],
                "recall": v["recall"],
                "f1": v["f1-score"],
                "n": v["support"],
            }
            for k, v in report.items()
            if isinstance(v, dict) and "f1-score" in v
        },
    }


def calibration_table(
    y_true: np.ndarray, y_prob: np.ndarray, bins: int = 10
) -> list[dict[str, float]]:
    y_true = np.asarray(y_true).astype(float)
    y_prob = np.asarray(y_prob, dtype=float)
    edges = np.linspace(0, 1, bins + 1)
    rows: list[dict[str, float]] = []
    for lo, hi in pairwise(edges):
        mask = (y_prob >= lo) & (y_prob < hi if hi < 1 else y_prob <= hi)
        if not mask.any():
            continue
        rows.append(
            {
                "bin_low": float(lo),
                "bin_high": float(hi),
                "n": int(mask.sum()),
                "mean_predicted": float(y_prob[mask].mean()),
                "observed_rate": float(y_true[mask].mean()),
            }
        )
    return rows


def beats_baseline(model_metrics: dict, baseline_metrics: dict, key: str = "roc_auc") -> bool:
    model_score, baseline_score = model_metrics.get(key), baseline_metrics.get(key)
    if model_score is None or baseline_score is None:
        return False
    return float(model_score) > float(baseline_score)
