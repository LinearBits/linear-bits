#!/usr/bin/env python3
"""Run sqlc diff or generate against the unified schema migrations."""

from pathlib import Path
import glob
import os
import re
import shutil
import subprocess
import sys
import tempfile


repo = Path(__file__).resolve().parents[2]
backend = repo / "backend"
migration_dir = backend / "db" / "migrations"
command = sys.argv[1] if len(sys.argv) == 2 else "diff"
if command == "--check":
    command = "diff"
if command not in {"diff", "generate"} or len(sys.argv) > 2:
    raise SystemExit("usage: check-backend-sqlc.py [diff|generate]")


MODULE_ORDER = [
    "base",
    "identity",
    "platform",
    "erp",
    "billing",
    "learn",
    "jobs",
    "collab",
    "video",
]
MODULE_RANK = {mod: idx for idx, mod in enumerate(MODULE_ORDER)}


def migration_sort_key(rel_path: str):
    if "/" in rel_path:
        mod, name = rel_path.split("/", 1)
        m_rank = MODULE_RANK.get(mod, len(MODULE_ORDER))
    else:
        mod, name = "", rel_path
        m_rank = -1
    prefix = name.split("_", 1)[0]
    ts_rank = 1 if len(prefix) >= 14 and prefix[:14].isdigit() else 0
    return (m_rank, mod, ts_rank, name)


expected = []
for mod in MODULE_ORDER:
    mod_dir = migration_dir / mod
    if not mod_dir.is_dir():
        continue
    for path in sorted(mod_dir.glob("*.sql"), key=lambda p: migration_sort_key(f"{mod}/{p.name}")):
        expected.append(f"{mod}/{path.name}")
if not expected:
    expected = sorted((path.name for path in migration_dir.glob("*.sql")), key=migration_sort_key)

config = (backend / "sqlc.yaml").read_text()
schema_pattern = re.compile(r"^    schema:\n((?:      - \"[^\"]+\"\n)+)", re.MULTILINE)
blocks = list(schema_pattern.finditer(config))
if not blocks:
    raise SystemExit("backend/sqlc.yaml schema must be a list of db/migrations patterns")
covered = None
for block in blocks:
    block_covered = []
    for pattern in re.findall(r"\"([^\"]+)\"", block.group(1)):
        matched = sorted(
            Path(p).relative_to(migration_dir).as_posix()
            for p in glob.glob(str(backend / pattern))
        )
        block_covered += sorted(matched, key=migration_sort_key)
    if block_covered != expected:
        missing = sorted(set(expected) - set(block_covered))
        extra = sorted(set(block_covered) - set(expected))
        duplicated = sorted({name for name in block_covered if block_covered.count(name) > 1})
        raise SystemExit(
            "backend/sqlc.yaml schema patterns must list every migration exactly once, in order "
            f"(missing={missing} extra={extra} duplicated={duplicated} "
            f"in_order={sorted(block_covered, key=migration_sort_key) == block_covered})"
        )
    covered = block_covered

sqlc = shutil.which("sqlc")
if sqlc:
    try:
        version = subprocess.run([sqlc, "version"], capture_output=True, text=True, check=False)
        if version.returncode != 0 or version.stdout.strip() != "v1.31.1":
            sqlc = None
    except OSError:
        sqlc = None

(backend / "bin").mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(prefix="sqlc-", dir=backend / "bin") as tmp:
    def relative(path):
        return os.path.relpath(backend / path, tmp)

    # All current migrations live under explicit <module>/* schemas, so sqlc reads
    # the canonical files directly via relative paths.
    schema_paths = [relative(f"db/migrations/{rel}") for rel in covered]
    schema = "".join(f'      - "{path}"\n' for path in schema_paths)
    pinned = schema_pattern.sub("    schema:\n" + schema, config)
    pinned = re.sub(
        r"^(\s+(?:queries|out): )\"([^\"]+)\"$",
        lambda m: f'{m.group(1)}"{relative(m.group(2))}"',
        pinned,
        flags=re.MULTILINE,
    )
    pinned_config = Path(tmp) / "sqlc.yaml"
    pinned_config.write_text(pinned)
    result = subprocess.run(
        ([sqlc] if sqlc else ["go", "run", "github.com/sqlc-dev/sqlc/cmd/sqlc@v1.31.1"])
        + [command, "--file", str(pinned_config)],
        cwd=backend,
        check=False,
    )
raise SystemExit(result.returncode)
