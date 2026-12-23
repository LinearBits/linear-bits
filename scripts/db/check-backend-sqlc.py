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


def migration_order(name):
    return len(name.split("_", 1)[0]), name


names = sorted((path.name for path in migration_dir.glob("*.sql")), key=migration_order)

config = (backend / "sqlc.yaml").read_text()
schema_pattern = re.compile(r"^    schema:\n((?:      - \"[^\"]+\"\n)+)", re.MULTILINE)
blocks = list(schema_pattern.finditer(config))
if not blocks:
    raise SystemExit("backend/sqlc.yaml schema must be a list of db/migrations patterns")
expected = list(names)
covered = None
for block in blocks:
    block_covered = []
    for pattern in re.findall(r"\"([^\"]+)\"", block.group(1)):
        block_covered += sorted(Path(p).name for p in glob.glob(str(backend / pattern)))
    if block_covered != expected:
        missing = sorted(set(expected) - set(block_covered))
        extra = sorted(set(block_covered) - set(expected))
        duplicated = sorted({name for name in block_covered if block_covered.count(name) > 1})
        raise SystemExit(
            "backend/sqlc.yaml schema patterns must list every migration exactly once, in order "
            f"(missing={missing} extra={extra} duplicated={duplicated} "
            f"in_order={sorted(block_covered, key=migration_order) == block_covered})"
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

    # sqlc v1.31.1 ignores SET search_path; qualify only these catalog references
    # in temporary projections, keeping the applied migrations and all DDL intact.
    projections = {
        "20261202213500_erp_batch_expiry_calendar_date.sql": (
            # All VALUES arms are date, date - integer, or date + integer.
            # The explicit date type bridges sqlc's LATERAL VALUES inference.
            ("b.id, candidate.day\n", "b.id, candidate.day::date AS day\n", 1),
            ("FROM goods_receipts ", "FROM supply.goods_receipts ", 1),
            ("JOIN batches ", "JOIN supply.batches ", 1),
            ("ALTER TABLE batches ", "ALTER TABLE supply.batches ", 1),
            ("UPDATE batches ", "UPDATE supply.batches ", 1),
        ),
        "20261202230000_erp_attendance_intervals.sql": (
            ("ALTER TABLE attendance ", "ALTER TABLE people.attendance ", 1),
            ("ON attendance (", "ON people.attendance (", 2),
            ("ALTER TABLE timesheet_entries ", "ALTER TABLE people.timesheet_entries ", 1),
            ("FROM timesheet_entries ", "FROM people.timesheet_entries ", 1),
            ("JOIN attendance ", "JOIN people.attendance ", 1),
            ("UPDATE timesheet_entries ", "UPDATE people.timesheet_entries ", 1),
            ("ON timesheet_entries (", "ON people.timesheet_entries (", 1),
        ),
    }
    schema_paths = []
    for name in covered:
        rules = projections.get(name)
        if rules is None:
            schema_paths.append(relative("db/migrations/" + name))
            continue
        projected = (migration_dir / name).read_text()
        for original, qualified, expected_count in rules:
            if projected.count(original) != expected_count:
                raise SystemExit(f"sqlc projection drift in {name}: {original!r}")
            projected = projected.replace(original, qualified)
        (Path(tmp) / name).write_text(projected)
        schema_paths.append(name)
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
