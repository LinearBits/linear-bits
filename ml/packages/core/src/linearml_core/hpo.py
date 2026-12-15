"""Optuna hyperparameter search helpers with optional MLflow logging.

Optuna is optional (``linearml-core[hpo]``). Importing this module does not
require it; :func:`require_optuna` raises a clear error when the extra is missing.
"""

from __future__ import annotations

from typing import Any


def require_optuna() -> Any:
    """Import and return the ``optuna`` module, or raise with an install hint."""
    try:
        import optuna
    except ImportError as exc:  # pragma: no cover - depends on optional extra
        raise ImportError(
            "Optuna is required for HPO helpers. Install with: "
            "uv sync --package linearml-core --extra hpo"
        ) from exc
    return optuna


def create_study(
    *,
    study_name: str,
    direction: str = "minimize",
    storage: str | None = None,
    load_if_exists: bool = True,
    sampler: Any | None = None,
) -> Any:
    """Create (or resume) an Optuna study.

    ``storage`` defaults to an in-memory study. Pass a SQLite URL such as
    ``sqlite:///.local/optuna/studies.db`` for durable local search.
    """
    optuna = require_optuna()
    return optuna.create_study(
        study_name=study_name,
        direction=direction,
        storage=storage,
        load_if_exists=load_if_exists,
        sampler=sampler,
    )


def log_study_best_to_mlflow(
    study: Any,
    *,
    run_name: str | None = None,
    tags: dict[str, Any] | None = None,
) -> str | None:
    """Log the study's best params/value to MLflow via :mod:`linearml_core.tracking`.

    Returns the MLflow run id when logging succeeds, otherwise ``None``.
    """
    from linearml_core.tracking import start_run

    best = study.best_trial
    name = run_name or f"optuna-{study.study_name}-best"
    with start_run(name, tags={"hpo_engine": "optuna", **(tags or {})}) as run:
        run.log_params({f"best_{k}": v for k, v in best.params.items()})
        run.log_metrics({"best_value": float(best.value)} if best.value is not None else {})
        run.set_tags(
            {
                "optuna_study": study.study_name,
                "optuna_best_trial": str(best.number),
            }
        )
        return run.run_id
