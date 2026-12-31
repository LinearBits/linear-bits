"""Read the exact Git inputs shared by hosted workspace checks."""

from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path

WORKSPACE_PINS = {
    "linear-browser-extension",
    "linear-courses",
    "linear-encyclopedia",
    "linear-erp",
    "linear-job",
    "linear-memory-language",
    "linear-mobile",
    "linear-private",
}
PINS_PATH = ".github/workspace-revisions.json"
SHA = re.compile(r"[0-9a-f]{40}")
STANDALONE_ML_PYTHON = re.compile(
    r"ml/(?:packages/core|services/(?:gateway|hub|news|pad|resume|voice))/(?:src|tests)/.+\.py"
)


def git(*args: str, cwd: Path | None = None) -> bytes:
    return subprocess.check_output(
        ["git", "--no-replace-objects", *args],
        cwd=cwd,
        stderr=subprocess.DEVNULL,
        timeout=60,
    )


def changed_paths(base: str) -> list[str]:
    if not SHA.fullmatch(base) or base == "0" * 40:
        raise ValueError("invalid comparison commit")
    # Account for both endpoints of renames, including paths containing tabs/newlines.
    paths = git(
        "diff",
        "--no-renames",
        "--ignore-submodules=none",
        "--name-only",
        "-z",
        base,
        "HEAD",
        "--",
    )
    return os.fsdecode(paths).split("\0")[:-1]


def _unique_keys(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate workspace pin")
    return result


def _pins_at(revision: str) -> dict[str, str]:
    pins = json.loads(
        git("show", f"{revision}:{PINS_PATH}"), object_pairs_hook=_unique_keys
    )
    if not isinstance(pins, dict) or pins.keys() != WORKSPACE_PINS:
        raise ValueError("workspace pin set changed or is unrecognized")
    if not all(
        isinstance(value, str) and SHA.fullmatch(value) and value != "0" * 40
        for value in pins.values()
    ):
        raise ValueError("invalid workspace pin")
    return pins


def changed_pins(base: str) -> dict[str, tuple[str, str]]:
    before, after = _pins_at(base), _pins_at("HEAD")
    return {
        name: (old, after[name]) for name, old in before.items() if old != after[name]
    }
