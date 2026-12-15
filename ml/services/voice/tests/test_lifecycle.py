from __future__ import annotations

import os
import time
from pathlib import Path

from linearml_voice.api import _sweep_stale_temp_dirs


def test_stale_temp_sweep_stays_within_root(tmp_path: Path) -> None:
    root = tmp_path / "voice-root"
    stale = root / "jobs" / ".voice-stale"
    fresh = root / "jobs" / ".voice-fresh"
    outside = tmp_path / "outside"
    stale.mkdir(parents=True)
    fresh.mkdir()
    outside.mkdir()
    (stale / "chunk.wav").write_bytes(b"stale")
    old = time.time() - 3_600
    os.utime(stale, (old, old))
    link = root / ".voice-outside-link"
    link.symlink_to(outside, target_is_directory=True)

    _sweep_stale_temp_dirs(root.resolve(), max_age_seconds=60)

    assert not stale.exists()
    assert fresh.is_dir()
    assert link.is_symlink()
    assert outside.is_dir()
