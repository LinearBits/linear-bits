import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock
import zipfile


spec = importlib.util.spec_from_file_location("prepare_zen_native", Path(__file__).with_name("prepare-zen-native.py"))
zen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(zen)


class PreparationTests(unittest.TestCase):
    def test_corrupt_generated_binding_invalidates_cache(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            stage = root / "generation"
            stage.mkdir()
            (stage / "go.mod").write_text("module example.com/pinned\n")
            zen.publish(stage, root / "module", {"target": "darwin_arm64"})
            self.assertTrue(zen.ready(root / "module", {"target": "darwin_arm64"}))
            self.assertFalse(zen.ready(root / "module", {"target": "linux_arm64"}))
            (stage / "go.mod").write_text("module example.com/corrupt\n")
            self.assertFalse(zen.ready(root / "module", {"target": "darwin_arm64"}))

    def test_interrupted_publication_keeps_previous_complete_generation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            previous = root / "previous"
            previous.mkdir()
            (previous / "binding.go").write_text("complete")
            destination = root / "module"
            zen.publish(previous, destination, {"version": 1})
            stage = root / "new"
            stage.mkdir()
            (stage / "binding.go").write_text("replacement")
            with mock.patch.object(zen.os, "replace", side_effect=OSError("interrupted")):
                with self.assertRaisesRegex(OSError, "interrupted"):
                    zen.publish(stage, destination, {"version": 2})
            self.assertTrue(zen.ready(destination, {"version": 1}))
            self.assertEqual((destination / "binding.go").read_text(), "complete")

    def test_download_metadata_cannot_hide_corrupt_module_zip(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive_path = root / "module.zip"
            with zipfile.ZipFile(archive_path, "w") as archive:
                archive.writestr(f"{zen.MODULE}@{zen.VERSION}/go.mod", "corrupt")
            reported = {"Zip": str(archive_path), "Sum": zen.MODULE_SUM, "GoModSum": zen.MOD_SUM}
            with mock.patch.object(zen, "run", return_value=json.dumps(reported)):
                with self.assertRaisesRegex(ValueError, "ZIP checksum mismatch"):
                    zen.extract_module(root / "output", "darwin_arm64", {})
            self.assertFalse((root / "output").exists())

    def test_warm_preparation_does_not_download_or_republish(self):
        with tempfile.TemporaryDirectory() as directory:
            backend = Path(directory)
            (backend / "go.mod").write_text(f"module example.com/backend\ngo 1.26.11\nrequire {zen.MODULE} {zen.VERSION}\n")
            with mock.patch.object(zen, "run", return_value="darwin\narm64"), \
                    mock.patch.object(zen, "ready", return_value=True), \
                    mock.patch.object(zen, "llvm_tools", side_effect=AssertionError("unexpected download")), \
                    mock.patch.object(zen, "extract_module", side_effect=AssertionError("unexpected download")), \
                    mock.patch.object(zen, "publish", side_effect=AssertionError("unexpected publication")):
                zen.prepare(backend)


if __name__ == "__main__":
    unittest.main()
