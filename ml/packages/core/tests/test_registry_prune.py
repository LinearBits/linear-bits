from linearml_core.registry import (
    latest_artifact,
    list_module_versions,
    prune_old_versions,
    save_artifact,
)


def test_prune_keeps_newest(tmp_path):
    for _ in range(4):
        save_artifact("demo", lambda p: (p / "w").write_text("1"), {}, tmp_path)
    newest = latest_artifact("demo", tmp_path)
    removed = prune_old_versions("demo", tmp_path, keep=2)
    assert len(removed) == 2
    remaining = list_module_versions("demo", tmp_path)
    assert len(remaining) == 2
    assert remaining[-1] == newest
