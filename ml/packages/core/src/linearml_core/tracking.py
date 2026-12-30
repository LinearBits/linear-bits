"""Best-effort MLflow experiment tracking.

Wrapped so training never fails when the tracking server is down: it degrades
to a local ``sqlite`` file store and, failing that, to a no-op. MLflow is an
optional dependency (``linearml-core[tracking]``) — importing this module does
not require it; the calls are guarded.

Configuration (env, ``LINEAR_ML_*`` prefix):

- ``LINEAR_ML_MLFLOW_TRACKING_URI`` (default ``http://localhost:5001``)
- ``LINEAR_ML_MLFLOW_EXPERIMENT``  (default ``linear-ml``)

The MLflow **Model Registry** is used as a catalog only: a training run logs its
local artifact directory, then registers that run as a version of a named model
(``pad.ghostjobs``, ``erp.customer.churn``, ``news.sentiment``) and moves the
``champion`` alias onto it. Serving still loads from the filesystem registry
(:mod:`linearml_core.registry`) — nothing resolves ``models:/`` URIs.
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Iterator
from contextlib import contextmanager, suppress
from pathlib import Path
from typing import Any

from pydantic_settings import BaseSettings, SettingsConfigDict

from linearml_core.config import get_settings

logger = logging.getLogger(__name__)

_initialized = False
_INIT_LOCK = threading.Lock()

CHAMPION_ALIAS = "champion"


class _TrackingSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="LINEAR_ML_MLFLOW_", extra="ignore")
    tracking_uri: str = "http://localhost:5001"
    experiment: str = "linear-ml"


def _tracking_uri() -> str:
    return _TrackingSettings().tracking_uri


def _experiment() -> str:
    return _TrackingSettings().experiment


def _scalarize(d: dict[str, Any]) -> dict[str, Any]:
    return {k: (v if isinstance(v, int | float | str | bool) else str(v)) for k, v in d.items()}


def init_mlflow() -> None:
    """Point MLflow at the configured server, falling back to a local store.

    Only latches ``_initialized`` after a successful configure (server or local
    sqlite). Total failure leaves the latch clear so the next call can retry.
    """
    global _initialized
    if _initialized:
        return
    with _INIT_LOCK:
        if _initialized:
            return
        try:
            import mlflow

            try:
                mlflow.set_tracking_uri(_tracking_uri())
                mlflow.set_experiment(_experiment())
            except Exception as exc:
                logger.debug("mlflow server unavailable, falling back to local sqlite: %s", exc)
                data_dir = Path(get_settings().data_root).resolve()
                data_dir.mkdir(parents=True, exist_ok=True)
                mlflow.set_tracking_uri(f"sqlite:///{data_dir / 'mlflow.db'}")
                mlflow.set_experiment(_experiment())
            _initialized = True
        except Exception as exc:
            logger.debug("mlflow tracking disabled: %s", exc)
            # Leave uninitialized so a later call can retry after deps recover.


class RunHandle:
    """Thin wrapper over an MLflow run; every method is best-effort."""

    def __init__(self, run: Any = None) -> None:
        self._run = run

    @property
    def run_id(self) -> str | None:
        try:
            return self._run.info.run_id if self._run else None
        except Exception:
            return None

    def log_params(self, params: dict[str, Any]) -> None:
        try:
            import mlflow

            if self._run:
                mlflow.log_params(_scalarize(params))
        except Exception as exc:
            logger.debug("mlflow log_params skipped: %s", exc)

    def log_metrics(self, metrics: dict[str, float], step: int | None = None) -> None:
        try:
            import mlflow

            if self._run:
                mlflow.log_metrics({k: float(v) for k, v in metrics.items()}, step=step)
        except Exception as exc:
            logger.debug("mlflow log_metrics skipped: %s", exc)

    def log_artifacts(self, local_dir: str) -> None:
        try:
            import mlflow

            if self._run:
                mlflow.log_artifacts(local_dir)
        except Exception as exc:
            logger.debug("mlflow log_artifacts skipped: %s", exc)

    def set_tags(self, tags: dict[str, Any]) -> None:
        try:
            import mlflow

            if self._run:
                mlflow.set_tags(_scalarize(tags))
        except Exception as exc:
            logger.debug("mlflow set_tags skipped: %s", exc)

    def register_model(
        self,
        name: str,
        *,
        alias: str = CHAMPION_ALIAS,
        tags: dict[str, Any] | None = None,
    ) -> str | None:
        """Catalog this run's logged artifacts as a version of ``name``.

        Call after :meth:`log_artifacts` so the registered version points at a
        run whose artifact tree already holds the model files.
        """
        run_id = self.run_id
        if run_id is None:
            return None
        return register_model_version(run_id, name, alias=alias, tags=tags)


def register_model_version(
    run_id: str,
    name: str,
    *,
    alias: str = CHAMPION_ALIAS,
    tags: dict[str, Any] | None = None,
) -> str | None:
    """Register ``run_id``'s artifact tree as a new version of ``name``.

    Creates the registered model when it does not exist yet and points ``alias``
    at the new version. Returns the version number, or ``None`` when the registry
    is unavailable — registration never fails a training run.

    Assumes the caller already pointed MLflow at a tracking URI (via
    :func:`init_mlflow`, which :func:`start_run` does); it deliberately does not
    re-initialize so services with their own tracker config keep it.
    """
    try:
        from mlflow.exceptions import MlflowException
        from mlflow.tracking import MlflowClient
    except ImportError:
        return None
    try:
        client = MlflowClient()
        run = client.get_run(run_id)
        try:
            client.create_registered_model(name)
        except MlflowException as exc:
            if exc.error_code not in ("RESOURCE_ALREADY_EXISTS", "ALREADY_EXISTS"):
                raise
        version = client.create_model_version(
            name,
            source=run.info.artifact_uri,
            run_id=run_id,
            await_creation_for=0,
            tags=_scalarize(tags or {}),
        ).version
    except Exception:
        return None
    with suppress(Exception):
        client.set_registered_model_alias(name, alias, version)
    return str(version)


def register_local_artifact(
    name: str,
    local_dir: str | Path,
    *,
    tags: dict[str, Any] | None = None,
    run_name: str | None = None,
    alias: str = CHAMPION_ALIAS,
) -> str | None:
    """Catalog an artifact directory that was produced outside a tracked run.

    Logs the directory under a short run so the registered version has a
    resolvable source, then aliases it. Used by the ``register-models`` CLIs to
    backfill models trained before registry cataloging (or with MLflow off).
    """
    path = Path(local_dir)
    if not path.is_dir():
        return None
    version_tags = {"local_path": str(path), **(tags or {})}
    with start_run(run_name or f"import-{name}", tags=version_tags) as run:
        run.log_artifacts(str(path))
        return run.register_model(name, alias=alias, tags=version_tags)


@contextmanager
def start_run(run_name: str, tags: dict[str, Any] | None = None) -> Iterator[RunHandle]:
    """Context manager yielding a :class:`RunHandle`; degrades to a no-op run."""
    init_mlflow()
    handle = RunHandle(None)
    run_cm = None
    try:
        import mlflow

        run_cm = mlflow.start_run(run_name=run_name)
        handle = RunHandle(run_cm.__enter__())
        if tags:
            handle.set_tags(tags)
    except Exception:
        run_cm = None
    try:
        yield handle
    except BaseException as exc:
        if run_cm is not None:
            with suppress(Exception):
                run_cm.__exit__(type(exc), exc, exc.__traceback__)
            run_cm = None
        raise
    finally:
        if run_cm is not None:
            with suppress(Exception):
                run_cm.__exit__(None, None, None)
