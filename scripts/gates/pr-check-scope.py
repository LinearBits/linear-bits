"""Select Fast PR checks for the diff against a specific Git commit."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from fnmatch import fnmatchcase
from pathlib import Path

from workspace_diff import (
    PINS_PATH,
    STANDALONE_ML_PYTHON,
    changed_paths,
    changed_pins,
    git,
)


DOC_PATHS = """
docs/* README.md AGENTS.md */AGENTS.md CONTRIBUTING.md LICENSE* NOTICE CLA.md SECURITY.md
CODE_OF_CONDUCT.md TRADEMARKS.md COMMERCIAL-LICENSE.md .github/ISSUE_TEMPLATE/*
.github/PULL_REQUEST_TEMPLATE.md .github/CODEOWNERS web/content/articles/AUTHORING.md
""".split()
GLOBAL_PATHS = """
.github/workflows/pr-checks.yml .github/actions/checkout-workspace/* .nvmrc package.json
package-lock.json Makefile tsconfig*.json scripts/build-workspaces.mjs scripts/ensure-content-sync.mjs
scripts/postinstall.mjs scripts/lib/sibling*.mjs scripts/gates/* scripts/sync-installed-packs.mjs
.oxfmtrc.jsonc oxlint.config.mjs
""".split()
BACKEND_PATHS = """
backend/* extensions/study-journal/* scripts/qa/* scripts/goTestSkipAllowlist.mjs
scripts/check-openapi-drift.mjs scripts/db/*
""".split()
SNAPSHOT_PATHS = {
    "scripts/pre-deploy-database-gate.sh",
    "scripts/railway-private-db-snapshot.py",
    "scripts/release/pre-deploy-database-gate.test.mjs",
    "scripts/release/workspace-database-inputs.mjs",
    "scripts/verify-pg18-snapshot.sh",
    "scripts/verify-pg18-snapshot.test.mjs",
}
LANE_PATHS = {
    "shared-anim": [
        "packages/*",
        "extensions/*",
        "scripts/*",
        "web/*",
        ".github/oxlint-rule-baselines.json",
    ],
    "learn-ext": [
        "web/*",
        "packages/*",
        "extensions/*",
        "linear-services/*",
        "scripts/release/*",
        "Dockerfile",
    ],
    "content-pipeline": """
        web/src/content/* web/src/lib/_generated/* web/src/plugins/* web/src/data/* web/content/*
        web/scripts/generators/* web/scripts/gates/* web/scripts/lib/* web/server/judge/*
        web/public/seo-route-shells.json web/public/sitemap.xml backend/packs/* backend/db/seeds/*
        backend/internal/domains/learning/techskills/* backend/internal/platform/itemalias/*
        packages/sdk/* packages/anim-animations/* packages/anim-runtime/* packages/rooms-3d/*
    """.split(),
    "learn-web": """
        web/* packages/* extensions/* linear-services/* backend/packs/* backend/db/seeds/*
        backend/internal/domains/learning/*
    """.split(),
    "learn-detached-ml": """
        web/* packages/sdk/* packages/rooms-3d/* packages/design/* packages/shared/* packages/anim-*
    """.split(),
    "backend-oss": BACKEND_PATHS,
    "backend-full": [
        *BACKEND_PATHS,
        "scripts/migrate-db.sh",
        "packages/anim-animations/src/curated.generated.ts",
    ],
    "erp-database": ["backend/db/migrations/*", "backend/shared/migrate/*"],
    "release-database": [
        "scripts/check-migrations.sh",
        "scripts/portable/release-pins.mjs",
        "scripts/stage-release-dependencies.mjs",
    ],
}
ALL_LANES = set(LANE_PATHS) | {"backend-integration"}

# The checkout-workspace inputs in pr-checks.yml define which jobs consume each sibling.
WEB_LANES = {
    "shared-anim",
    "learn-ext",
    "content-pipeline",
    "learn-web",
    "learn-detached-ml",
}
PIN_LANES = {
    "linear-browser-extension": set(),
    "linear-courses": WEB_LANES,
    "linear-encyclopedia": WEB_LANES,
    "linear-erp": WEB_LANES | {"backend-full", "erp-database"},
    "linear-job": WEB_LANES | {"backend-full"},
    "linear-memory-language": {"learn-ext", "content-pipeline", "learn-web"},
    "linear-mobile": set(),
    "linear-private": set(),
}


def matching(patterns: list[str], path: str) -> bool:
    return any(fnmatchcase(path, pattern) for pattern in patterns)


def backend_tree(repo: Path, expected: str, allowed: list[str]) -> set[bytes]:
    if (
        git("rev-parse", "--verify", "HEAD^{commit}", cwd=repo).decode().strip()
        != expected
    ):
        raise ValueError("checkout differs from pinned commit")

    # A recursive tree records file modes, object IDs and paths without downloading blobs.
    entries = git("ls-tree", "-r", "-z", "HEAD", cwd=repo).split(b"\0")
    kept = set()
    for entry in filter(None, entries):
        metadata, path = entry.split(b"\t", 1)
        if not metadata.startswith(b"100644 blob ") or not matching(
            allowed, os.fsdecode(path)
        ):
            kept.add(entry)
    return kept


def ui_only_pin(name: str, before: str, after: str) -> bool:
    # ERP's Go contracts read generated TypeScript and OpenAPI data. Backend-unit
    # also validates UI list sorts and Jobs UI contracts, even on a UI-only pin.
    allowed = ["docs/*.md", "web/*.tsx", "web/*.css"]
    if name == "linear-job":
        allowed.append("web/apps/jobs/shell/*.ts")
    elif name == "linear-erp":
        allowed.extend(
            ["web/apps/erp/shell/learnRail.ts", "web/apps/erp/shell/learnRail.test.ts"]
        )
    try:
        root = Path("..") / "pin-comparison" / name
        return backend_tree(root / "before", before, allowed) == backend_tree(
            root / "after", after, allowed
        )
    except (OSError, ValueError, subprocess.SubprocessError):
        print(
            f"Missing pinned tree for {name}; retaining its database checks.",
            file=sys.stderr,
        )
        return False


def select(
    base: str, plan_only: bool
) -> tuple[bool, set[str], dict[str, dict[str, str]]]:
    host_lanes: set[str] = set()
    pin_lanes: set[str] = set()
    backend_pins: dict[str, dict[str, str]] = {}
    docs_only = True
    for path in changed_paths(base):
        if matching(DOC_PATHS, path):
            continue
        docs_only = False
        if STANDALONE_ML_PYTHON.fullmatch(path):
            # Community setup tests these packages on the same push and pull request events.
            continue
        if path in SNAPSHOT_PATHS:
            host_lanes.add("release-database")
            continue
        if path == PINS_PATH:
            for name, (before, after) in changed_pins(base).items():
                if name not in PIN_LANES:
                    return False, ALL_LANES, {}
                lanes = PIN_LANES[name]
                pin_lanes.update(lanes)
                if "backend-full" in lanes:
                    backend_pins[name] = {"before": before, "after": after}
            continue
        if matching(GLOBAL_PATHS, path):
            return False, ALL_LANES, {}
        affected = {
            lane for lane, patterns in LANE_PATHS.items() if matching(patterns, path)
        }
        if not affected:
            return False, ALL_LANES, {}
        host_lanes.update(affected)

    selected = host_lanes | pin_lanes
    if "backend-full" in selected:
        selected.add("backend-integration")
    comparisons = {
        name: pins
        for name, pins in backend_pins.items()
        if "backend-full" not in host_lanes
        or (name == "linear-erp" and "erp-database" not in host_lanes)
    }
    if plan_only or not comparisons:
        return docs_only, selected, comparisons

    ui_only = {name for name, pins in comparisons.items() if ui_only_pin(name, **pins)}
    if "backend-full" not in host_lanes and backend_pins.keys() <= ui_only:
        selected.discard("backend-integration")
    if "erp-database" not in host_lanes and "linear-erp" in ui_only:
        selected.discard("erp-database")
    return docs_only, selected, comparisons


def main(base: str, plan_only: bool) -> None:
    try:
        docs_only, selected, comparisons = select(base, plan_only)
    except (ValueError, OSError, subprocess.SubprocessError):
        print(
            "Using the full matrix because Git history or valid workspace pins are unavailable.",
            file=sys.stderr,
        )
        docs_only, selected, comparisons = False, ALL_LANES, {}
    if plan_only:
        print(f"pins={json.dumps(comparisons, separators=(',', ':'))}")
        return
    print(f"docs-only={str(docs_only).lower()}")
    for lane in sorted(ALL_LANES):
        print(f"{lane}={str(lane in selected).lower()}")


if __name__ == "__main__":
    main(sys.argv[1], "--plan" in sys.argv[2:])
