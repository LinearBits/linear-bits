from __future__ import annotations

import pytest

from linearml_core import hpo


def test_require_optuna_or_skip() -> None:
    try:
        optuna = hpo.require_optuna()
    except ImportError:
        pytest.skip("optuna extra not installed")
    assert optuna is not None


def test_create_study_and_optimize() -> None:
    try:
        study = hpo.create_study(study_name="unit-test-study", direction="minimize")
    except ImportError:
        pytest.skip("optuna extra not installed")

    def objective(trial):
        x = trial.suggest_float("x", -2.0, 2.0)
        return (x - 1.0) ** 2

    study.optimize(objective, n_trials=8)
    assert study.best_value is not None
    assert "x" in study.best_params
