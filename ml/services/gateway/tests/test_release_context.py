from __future__ import annotations

import importlib.util
import json
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[4]
spec = importlib.util.spec_from_file_location(
    "stage_ml_context", ROOT / "scripts/stage-ml-context.py"
)
assert spec is not None and spec.loader is not None
staging = importlib.util.module_from_spec(spec)
spec.loader.exec_module(staging)


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()


def fixture(tmp_path):
    repo = tmp_path / "repo"
    repo.mkdir()
    git(repo, "init", "-q")
    git(repo, "config", "user.email", "fixture@example.invalid")
    git(repo, "config", "user.name", "Fixture")
    files = {
        "ml/Dockerfile": "FROM committed-fixture\n",
        "ml/.gitignore": "/artifacts/\n.env\n",
    }
    for relative, content in files.items():
        path = repo / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
    git(repo, "add", "ml")
    git(repo, "commit", "-qm", "fixture")
    artifact = repo / "ml/artifacts/insight/v1"
    artifact.mkdir(parents=True)
    (artifact / "metadata.json").write_text("{}\n")
    (repo / "ml/Dockerfile").write_text("DIRTY INPUT MUST NOT SHIP\n")
    (repo / "ml/.env").write_text("PRIVATE_FIXTURE=excluded\n")
    return repo


def test_stage_uses_committed_source_and_excludes_local_models(tmp_path):
    repo = fixture(tmp_path)
    dest = tmp_path / "context"
    result = staging.stage_context(repo, dest)
    assert (dest / "Dockerfile").read_text() == "FROM committed-fixture\n"
    assert not (dest / "ml").exists()
    assert not (dest / ".env").exists()
    assert not (dest / "artifacts").exists()
    assert result["source_revision"] == git(repo, "rev-parse", "HEAD")
    assert json.loads((dest / ".release-ml.json").read_text()) == result


def test_stage_refuses_existing_destination(tmp_path):
    repo = fixture(tmp_path)
    dest = tmp_path / "context"
    dest.mkdir()
    existing = dest / "keep.txt"
    existing.write_text("preserve")
    with pytest.raises(ValueError, match="empty"):
        staging.stage_context(repo, dest)
    assert existing.read_text() == "preserve"


def test_stage_refuses_retired_model_image(tmp_path):
    repo = fixture(tmp_path)
    (repo / "ml/Dockerfile").write_text("FROM base\nCOPY artifacts artifacts\n")
    git(repo, "add", "ml/Dockerfile")
    git(repo, "commit", "-qm", "retired image")
    with pytest.raises(ValueError, match="retired"):
        staging.stage_context(repo, tmp_path / "context")
