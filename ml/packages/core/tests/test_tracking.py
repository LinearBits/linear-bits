from __future__ import annotations

import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from linearml_core import tracking


class FakeRunContext:
    def __init__(self) -> None:
        self.exit_args: tuple[object, object, object] | None = None

    def __enter__(self):
        return SimpleNamespace(info=SimpleNamespace(run_id="run-1"))

    def __exit__(self, exception_type, exception, traceback) -> bool:
        self.exit_args = (exception_type, exception, traceback)
        return False


@pytest.fixture
def fake_mlflow(monkeypatch: pytest.MonkeyPatch) -> FakeRunContext:
    context = FakeRunContext()
    module = SimpleNamespace(start_run=lambda **_: context)
    monkeypatch.setitem(sys.modules, "mlflow", module)
    monkeypatch.setattr(tracking, "init_mlflow", lambda: None)
    return context


class FakeMlflowException(Exception):
    def __init__(self, error_code: str) -> None:
        super().__init__(error_code)
        self.error_code = error_code


class FakeRegistry:
    """Records Model Registry calls made through ``mlflow`` / ``MlflowClient``."""

    def __init__(self, *, register_fails: bool = False, alias_fails: bool = False) -> None:
        self.register_fails = register_fails
        self.alias_fails = alias_fails
        self.create_error: str | None = None
        self.registered: list[dict[str, object]] = []
        self.aliases: list[tuple[str, str, str]] = []
        self.logged_dirs: list[str] = []

    def get_run(self, run_id):
        return SimpleNamespace(
            info=SimpleNamespace(artifact_uri=f"file:///runs/{run_id}/artifacts")
        )

    def create_registered_model(self, name):
        if self.create_error:
            raise FakeMlflowException(self.create_error)
        return SimpleNamespace(name=name)

    def create_model_version(self, name, *, source, run_id, await_creation_for=None, tags=None):
        if self.register_fails:
            raise RuntimeError("registry unavailable")
        self.registered.append(
            {
                "source": source,
                "run_id": run_id,
                "name": name,
                "await": await_creation_for,
                "tags": dict(tags or {}),
            }
        )
        return SimpleNamespace(version="7")

    def set_registered_model_alias(self, name, alias, version) -> None:
        if self.alias_fails:
            raise RuntimeError("alias unsupported")
        self.aliases.append((name, alias, version))


@pytest.fixture
def fake_registry(monkeypatch: pytest.MonkeyPatch) -> FakeRegistry:
    registry = FakeRegistry()
    context = FakeRunContext()
    module = SimpleNamespace(
        start_run=lambda **_: context,
        log_artifacts=registry.logged_dirs.append,
        set_tags=lambda *_, **__: None,
    )
    monkeypatch.setitem(sys.modules, "mlflow", module)
    monkeypatch.setitem(
        sys.modules,
        "mlflow.exceptions",
        SimpleNamespace(MlflowException=FakeMlflowException),
    )
    monkeypatch.setitem(
        sys.modules,
        "mlflow.tracking",
        SimpleNamespace(MlflowClient=lambda *_, **__: registry),
    )
    monkeypatch.setattr(tracking, "init_mlflow", lambda: None)
    return registry


def test_successful_run_closes_as_success(fake_mlflow: FakeRunContext) -> None:
    with tracking.start_run("demo") as run:
        assert run.run_id == "run-1"

    assert fake_mlflow.exit_args == (None, None, None)


def test_failed_run_passes_exception_to_mlflow(fake_mlflow: FakeRunContext) -> None:
    with (
        pytest.raises(RuntimeError, match="training failed"),
        tracking.start_run("demo"),
    ):
        raise RuntimeError("training failed")

    assert fake_mlflow.exit_args is not None
    exception_type, exception, traceback = fake_mlflow.exit_args
    assert exception_type is RuntimeError
    assert str(exception) == "training failed"
    assert traceback is not None


def test_register_model_versions_the_run_and_moves_champion(fake_registry: FakeRegistry) -> None:
    with tracking.start_run("pad-ghostjobs") as run:
        version = run.register_model("pad.ghostjobs", tags={"module": "ghostjobs"})

    assert version == "7"
    assert fake_registry.registered == [
        {
            "source": "file:///runs/run-1/artifacts",
            "run_id": "run-1",
            "name": "pad.ghostjobs",
            "await": 0,
            "tags": {"module": "ghostjobs"},
        }
    ]
    assert fake_registry.aliases == [("pad.ghostjobs", "champion", "7")]


def test_register_model_returns_none_when_registry_unavailable(
    monkeypatch: pytest.MonkeyPatch, fake_registry: FakeRegistry
) -> None:
    monkeypatch.setattr(fake_registry, "register_fails", True)

    with tracking.start_run("pad-ghostjobs") as run:
        assert run.register_model("pad.ghostjobs") is None

    assert fake_registry.aliases == []


@pytest.mark.parametrize("code", ["RESOURCE_ALREADY_EXISTS", "ALREADY_EXISTS"])
def test_register_model_versions_an_existing_name(fake_registry: FakeRegistry, code: str) -> None:
    fake_registry.create_error = code

    with tracking.start_run("pad-ghostjobs") as run:
        assert run.register_model("pad.ghostjobs") == "7"

    assert fake_registry.registered[0]["run_id"] == "run-1"
    assert fake_registry.aliases == [("pad.ghostjobs", "champion", "7")]


def test_register_model_stops_after_permission_failure(fake_registry: FakeRegistry) -> None:
    fake_registry.create_error = "PERMISSION_DENIED"

    with tracking.start_run("pad-ghostjobs") as run:
        assert run.register_model("pad.ghostjobs") is None

    assert fake_registry.registered == []
    assert fake_registry.aliases == []


def test_register_model_survives_alias_failure(
    monkeypatch: pytest.MonkeyPatch, fake_registry: FakeRegistry
) -> None:
    monkeypatch.setattr(fake_registry, "alias_fails", True)

    with tracking.start_run("pad-ghostjobs") as run:
        assert run.register_model("pad.ghostjobs") == "7"


def test_register_model_without_active_run_is_noop(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tracking, "init_mlflow", lambda: None)
    monkeypatch.setitem(sys.modules, "mlflow", SimpleNamespace())

    with tracking.start_run("pad-ghostjobs") as run:
        assert run.run_id is None
        assert run.register_model("pad.ghostjobs") is None


def test_register_local_artifact_logs_dir_then_registers(
    tmp_path: Path, fake_registry: FakeRegistry
) -> None:
    artifact = tmp_path / "ghostjobs" / "v1"
    artifact.mkdir(parents=True)
    (artifact / "model.joblib").write_text("stub")

    version = tracking.register_local_artifact("pad.ghostjobs", artifact, tags={"service": "pad"})

    assert version == "7"
    assert fake_registry.logged_dirs == [str(artifact)]
    assert fake_registry.registered[0]["tags"] == {
        "local_path": str(artifact),
        "service": "pad",
    }
    assert fake_registry.aliases == [("pad.ghostjobs", "champion", "7")]


def test_register_local_artifact_skips_missing_dir(
    tmp_path: Path, fake_registry: FakeRegistry
) -> None:
    assert tracking.register_local_artifact("pad.ghostjobs", tmp_path / "absent") is None
    assert fake_registry.registered == []
