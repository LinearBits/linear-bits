from pathlib import Path

import pytest

from linearml_hub.registry import load_registry

MANIFEST = Path(__file__).parents[1] / "src" / "linearml_hub" / "services.toml"


def test_default_manifest_registers_every_application_and_tool() -> None:
    registry = load_registry(MANIFEST)
    assert [service.id for service in registry.services] == [
        "pad",
        "erp",
        "news",
        "resume",
        "voice",
    ]
    assert {tool.id for tool in registry.tools} >= {"mlflow", "prefect", "minio", "jupyter"}


def test_manifest_urls_are_environment_overridable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LINEAR_ML_HUB__PAD_URL", "http://pad-api:8092")
    monkeypatch.setenv("LINEAR_ML_HUB__PAD_PUBLIC_URL", "https://ml.example/pad")
    pad = load_registry(MANIFEST).services[0]
    assert pad.probe_url == "http://pad-api:8092"
    assert pad.public_url == "https://ml.example/pad"
    assert pad.manifest_path == "/manifest"
