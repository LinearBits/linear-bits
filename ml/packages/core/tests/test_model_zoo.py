from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from sklearn.datasets import make_classification, make_regression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline

from linearml_core.model_zoo import (
    ModelSpec,
    ModelZoo,
    benchmark_holdout,
    build_tabular_preprocessor,
    default_model_zoo,
)


def test_default_zoo_has_twenty_seven_cpu_variations() -> None:
    zoo = default_model_zoo(cpu_threads=1)
    assert len(zoo.list()) == 27
    assert len(zoo.list("classification")) == 9
    assert len(zoo.list("regression")) == 9
    assert len(zoo.list("clustering")) == 5
    assert len(zoo.list("anomaly")) == 4
    assert all(spec.license_spdx == "bsd-3-clause" for spec in zoo.list())


def test_model_zoo_is_team_extensible() -> None:
    zoo = ModelZoo()
    spec = ModelSpec("custom.mean", "regression", "custom", lambda params: params)
    zoo.register(spec)
    assert zoo.build("custom.mean", alpha=1) == {"alpha": 1}
    with pytest.raises(ValueError, match="already registered"):
        zoo.register(spec)


def test_binary_holdout_benchmark_selects_a_champion() -> None:
    x, y = make_classification(
        n_samples=350,
        n_features=12,
        n_informative=8,
        class_sep=1.5,
        random_state=7,
    )
    x_train, x_val, y_train, y_val = train_test_split(
        x, y, test_size=0.25, random_state=7, stratify=y
    )
    zoo = default_model_zoo(cpu_threads=1)
    report = benchmark_holdout(
        zoo,
        (
            "classification.logistic_regression",
            "classification.sgd_log_loss",
            "classification.hist_gradient_boosting",
        ),
        x_train,
        y_train,
        x_val,
        y_val,
        problem_type="classification",
    )
    assert report.metric == "roc_auc"
    assert report.champion is not None
    assert report.champion.score is not None and report.champion.score > 0.85
    assert all(record.train_seconds >= 0 for record in report.records)


def test_regression_benchmark_uses_negative_rmse() -> None:
    x, y = make_regression(n_samples=200, n_features=8, noise=1.0, random_state=7)
    x_train, x_val, y_train, y_val = train_test_split(x, y, test_size=0.25, random_state=7)
    report = benchmark_holdout(
        default_model_zoo(),
        ("regression.ridge", "regression.hist_gradient_boosting"),
        x_train,
        y_train,
        x_val,
        y_val,
        problem_type="regression",
    )
    assert report.metric == "neg_root_mean_squared_error"
    assert report.champion is not None
    assert report.champion.score is not None and report.champion.score < 0


def test_tabular_preprocessor_handles_missing_and_unknown_categories() -> None:
    train = pd.DataFrame({"amount": [1.0, None, 3.0], "kind": ["a", "b", "a"]})
    validation = pd.DataFrame({"amount": [None], "kind": ["new"]})
    preprocessor = build_tabular_preprocessor(
        numeric_columns=["amount"], categorical_columns=["kind"]
    )
    model = make_pipeline(
        preprocessor,
        default_model_zoo().build("regression.ridge"),
    )
    model.fit(train, np.array([1.0, 2.0, 3.0]))
    prediction = model.predict(validation)
    assert prediction.shape == (1,)


def test_benchmark_rejects_wrong_problem_family() -> None:
    with pytest.raises(ValueError, match="not requested"):
        benchmark_holdout(
            default_model_zoo(),
            ("regression.ridge",),
            [[0.0], [1.0]],
            [0, 1],
            [[2.0], [3.0]],
            [0, 1],
            problem_type="classification",
        )
