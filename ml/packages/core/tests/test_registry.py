import pytest

from linearml_core.registry import (
    ArtifactIntegrityError,
    file_sha256,
    latest_artifact,
    list_artifacts,
    load_metadata,
    save_artifact,
    verify_artifact_checksums,
)


def test_registry_roundtrip(tmp_path):
    path = save_artifact(
        "demo",
        save_fn=lambda p: (p / "weights.txt").write_text("w"),
        metadata={"metrics": {"roc_auc": 0.9}},
        artifact_root=tmp_path,
    )
    assert (path / "weights.txt").read_text() == "w"
    meta = load_metadata(path)
    assert meta["artifact_schema_version"] == 1
    assert meta["module"] == "demo"
    assert meta["metrics"]["roc_auc"] == 0.9
    assert meta["files_sha256"]["weights.txt"] == file_sha256(path / "weights.txt")
    verify_artifact_checksums(path, meta)
    assert latest_artifact("demo", tmp_path) == path
    assert latest_artifact("missing", tmp_path) is None
    infos = list_artifacts(tmp_path)
    assert len(infos) == 1 and infos[0].module == "demo"


def test_registry_latest_prefers_newest(tmp_path):
    save_artifact("demo", lambda p: None, {}, tmp_path)
    second = save_artifact("demo", lambda p: None, {}, tmp_path)
    assert latest_artifact("demo", tmp_path) == second


def test_failed_artifact_save_keeps_only_the_previous_complete_version(tmp_path):
    previous = save_artifact("demo", lambda p: (p / "model.bin").write_text("old"), {}, tmp_path)

    def failing_save(path):
        (path / "model.bin").write_text("partial")
        (path / "metadata.json").write_text("{")
        assert latest_artifact("demo", tmp_path) == previous
        assert [info.path for info in list_artifacts(tmp_path)] == [previous]
        raise OSError("save interrupted")

    with pytest.raises(OSError, match="save interrupted"):
        save_artifact("demo", failing_save, {}, tmp_path)
    assert list((tmp_path / "demo").iterdir()) == [previous]


def test_list_artifacts_skips_dirs_without_metadata(tmp_path):
    orphan = tmp_path / "demo" / "vorphan"
    orphan.mkdir(parents=True)
    (orphan / "weights.bin").write_text("x")
    assert list_artifacts(tmp_path) == []
    assert latest_artifact("demo", tmp_path) is None


@pytest.mark.parametrize("invalid_json", ["[1]", "{"])
def test_corrupt_metadata_does_not_hide_other_trained_models(tmp_path, invalid_json):
    healthy = save_artifact("healthy", lambda p: (p / "weights").write_text("w"), {}, tmp_path)
    broken = tmp_path / "broken" / "v20200101"
    broken.mkdir(parents=True)
    (broken / "metadata.json").write_text(invalid_json)

    with pytest.raises(ArtifactIntegrityError, match="metadata"):
        load_metadata(broken)
    assert [info.path for info in list_artifacts(tmp_path)] == [healthy]


def test_published_metrics_are_valid_json_when_a_score_is_undefined(tmp_path):
    artifact = save_artifact(
        "demo",
        lambda p: (p / "weights").write_text("w"),
        {"metrics": {"accuracy": float("nan"), "bounds": [0.5, float("inf")]}},
        tmp_path,
    )
    metadata = load_metadata(artifact)
    assert metadata["metrics"] == {"accuracy": None, "bounds": [0.5, None]}
    verify_artifact_checksums(artifact, metadata)


def test_verify_artifact_checksums_passes_and_rejects(tmp_path, caplog):
    weights = tmp_path / "model.joblib"
    weights.write_bytes(b"artifact-bytes")
    digest = file_sha256(weights)
    verify_artifact_checksums(tmp_path, {"files_sha256": {"model.joblib": digest}})

    with pytest.raises(ArtifactIntegrityError, match="checksum mismatch"):
        verify_artifact_checksums(tmp_path, {"checksums": {"model.joblib": "0" * 64}})

    with caplog.at_level("WARNING"):
        verify_artifact_checksums(tmp_path, {})
    assert "no files_sha256/checksums" in caplog.text


@pytest.mark.parametrize("outside", ["../outside.bin", "/tmp/outside.bin"])
def test_verify_artifact_checksums_rejects_paths_outside_artifact(tmp_path, outside):
    with pytest.raises(ArtifactIntegrityError, match="escapes artifact directory"):
        verify_artifact_checksums(tmp_path, {"files_sha256": {outside: "0" * 64}})


def test_registry_identity_cannot_be_overridden_by_caller_metadata(tmp_path):
    path = save_artifact(
        "real-module",
        lambda destination: (destination / "weights").write_text("ok"),
        {"module": "spoofed", "version": "spoofed", "artifact_schema_version": 999},
        tmp_path,
    )
    metadata = load_metadata(path)
    assert metadata["module"] == "real-module"
    assert metadata["version"] == path.name
    assert metadata["artifact_schema_version"] == 1


def test_list_module_versions_blocks_traversal(tmp_path):
    from linearml_core.registry import list_module_versions

    root = tmp_path / "artifacts"
    root.mkdir()
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "metadata.json").write_text('{"module": "outside"}')
    assert list_module_versions("..", root) == []
    assert list_module_versions("../outside", root) == []
    assert list_module_versions("a/b", root) == []
