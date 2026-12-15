"""Holdout benchmarking and tabular preprocessor helpers for the classical model zoo."""

from __future__ import annotations

import time
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any, Literal, Protocol

import numpy as np


class _ModelSpecLike(Protocol):
    problem_type: Literal["classification", "regression", "clustering", "anomaly"]

    def build(self, **overrides: Any) -> Any: ...


class _ModelZooLike(Protocol):
    def get(self, name: str) -> _ModelSpecLike: ...


@dataclass(frozen=True, slots=True)
class BenchmarkRecord:
    model: str
    status: Literal["ok", "failed", "budget_skipped"]
    metric: str
    score: float | None
    train_seconds: float
    predict_ms_per_row: float | None
    error: str | None = None


@dataclass(frozen=True, slots=True)
class BenchmarkReport:
    problem_type: Literal["classification", "regression"]
    metric: str
    records: tuple[BenchmarkRecord, ...]

    @property
    def champion(self) -> BenchmarkRecord | None:
        scored = [
            record for record in self.records if record.status == "ok" and record.score is not None
        ]
        return max(scored, key=lambda record: record.score or 0.0) if scored else None


def _row_count(values: Any) -> int:
    try:
        return len(values)
    except TypeError as exc:
        raise ValueError("features and labels must be sized") from exc


def benchmark_holdout(
    zoo: _ModelZooLike,
    names: Iterable[str],
    x_train: Any,
    y_train: Any,
    x_validation: Any,
    y_validation: Any,
    *,
    problem_type: Literal["classification", "regression"],
    budget_seconds: float | None = None,
) -> BenchmarkReport:
    """Fit variations on one honest holdout and report quality plus latency.

    Splitting remains the task's responsibility so temporal/group leakage rules
    are preserved.  A budget stops *new* variations from starting; it cannot
    pre-empt a native estimator that is already fitting.
    """
    if _row_count(x_train) != _row_count(y_train):
        raise ValueError("x_train and y_train lengths differ")
    if _row_count(x_validation) != _row_count(y_validation):
        raise ValueError("x_validation and y_validation lengths differ")
    if _row_count(y_validation) == 0:
        raise ValueError("validation holdout is empty")
    if budget_seconds is not None and budget_seconds <= 0:
        raise ValueError("budget_seconds must be positive")

    from sklearn.metrics import f1_score, mean_squared_error, roc_auc_score

    started = time.monotonic()
    records: list[BenchmarkRecord] = []
    metric_name = "roc_auc"
    unique_labels = np.unique(np.asarray(y_validation)) if problem_type == "classification" else []
    if problem_type == "classification" and len(unique_labels) != 2:
        metric_name = "f1_macro"
    elif problem_type == "regression":
        metric_name = "neg_root_mean_squared_error"

    for name in names:
        spec = zoo.get(name)
        if spec.problem_type != problem_type:
            raise ValueError(f"{name} is for {spec.problem_type}, not requested {problem_type}")
        if budget_seconds is not None and time.monotonic() - started >= budget_seconds:
            records.append(BenchmarkRecord(name, "budget_skipped", metric_name, None, 0.0, None))
            continue
        fit_started = time.perf_counter()
        try:
            estimator = spec.build()
            estimator.fit(x_train, y_train)
            train_seconds = time.perf_counter() - fit_started
            predict_started = time.perf_counter()
            predictions = estimator.predict(x_validation)
            predict_seconds = time.perf_counter() - predict_started
            if problem_type == "regression":
                score = -float(mean_squared_error(y_validation, predictions) ** 0.5)
            elif len(unique_labels) == 2:
                if hasattr(estimator, "predict_proba"):
                    decision = estimator.predict_proba(x_validation)[:, 1]
                elif hasattr(estimator, "decision_function"):
                    decision = estimator.decision_function(x_validation)
                else:
                    decision = predictions
                score = float(roc_auc_score(y_validation, decision))
            else:
                score = float(f1_score(y_validation, predictions, average="macro"))
            records.append(
                BenchmarkRecord(
                    model=name,
                    status="ok",
                    metric=metric_name,
                    score=score,
                    train_seconds=train_seconds,
                    predict_ms_per_row=1_000 * predict_seconds / _row_count(y_validation),
                )
            )
        except Exception as exc:
            records.append(
                BenchmarkRecord(
                    model=name,
                    status="failed",
                    metric=metric_name,
                    score=None,
                    train_seconds=time.perf_counter() - fit_started,
                    predict_ms_per_row=None,
                    error=f"{type(exc).__name__}: {exc}",
                )
            )
    return BenchmarkReport(problem_type, metric_name, tuple(records))


def build_tabular_preprocessor(
    *,
    numeric_columns: list[str],
    categorical_columns: list[str],
    dense: bool = True,
    minimum_category_frequency: int | float | None = None,
) -> Any:
    """Build a missing-safe numeric + categorical sklearn transformer."""
    from sklearn.compose import ColumnTransformer
    from sklearn.impute import SimpleImputer
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import OneHotEncoder, StandardScaler

    if not numeric_columns and not categorical_columns:
        raise ValueError("at least one numeric or categorical column is required")
    transformers: list[tuple[str, Any, list[str]]] = []
    if numeric_columns:
        transformers.append(
            (
                "numeric",
                make_pipeline(SimpleImputer(strategy="median"), StandardScaler()),
                numeric_columns,
            )
        )
    if categorical_columns:
        transformers.append(
            (
                "categorical",
                make_pipeline(
                    SimpleImputer(strategy="most_frequent"),
                    OneHotEncoder(
                        handle_unknown="ignore",
                        min_frequency=minimum_category_frequency,
                        sparse_output=not dense,
                    ),
                ),
                categorical_columns,
            )
        )
    return ColumnTransformer(transformers, remainder="drop", verbose_feature_names_out=False)
