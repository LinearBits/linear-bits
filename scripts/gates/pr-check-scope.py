"""Select Fast PR checks for the diff against a specific Git commit."""

from __future__ import annotations

import json
import os
import re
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
DOCS_OSS_PATHS = [
    *DOC_PATHS,
    ".github/workflows/*",
    ".github/actions/*",
    "scripts/check-docs*",
    "scripts/check-case-hazards*",
    "scripts/check-workspace-deps*",
    "scripts/check-oss-proof*",
    "scripts/check-migrations*",
    "scripts/prepare-source-export*",
    "scripts/source-export-push*",
    "scripts/contributor-preflight*",
    "scripts/gates/*",
    "web/scripts/gates/check-extension-isolation*",
]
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
BACKEND_FULL_HERMETIC_PATHS = [
    "backend/go.mod",
    "backend/go.sum",
    "backend/sqlc.yaml",
    "backend/shared/*",
    "backend/db/*",
    "extensions/study-journal/*",
    "scripts/qa/*",
    "scripts/goTestSkipAllowlist.mjs",
    "scripts/db/*",
    "scripts/migrate-db.sh",
    "packages/anim-animations/src/curated.generated.ts",
]
SNAPSHOT_PATHS = {
    "scripts/pre-deploy-database-gate.sh",
    "scripts/railway-private-db-snapshot.py",
    "scripts/release/pre-deploy-database-gate.test.mjs",
    "scripts/release/workspace-database-inputs.mjs",
    "scripts/verify-pg18-snapshot.sh",
    "scripts/verify-pg18-snapshot.test.mjs",
}
CONTENT_PATHS = """
web/src/content/* web/src/lib/_generated/* web/src/plugins/* web/src/data/* web/content/*
web/scripts/generators/* web/scripts/gates/* web/scripts/lib/* web/server/judge/*
web/public/seo-route-shells.json web/public/sitemap.xml backend/packs/* backend/db/seeds/*
backend/internal/domains/learning/techskills/* backend/internal/platform/itemalias/*
packages/sdk/* packages/anim-animations/* packages/anim-runtime/* packages/rooms-3d/*
""".split()
WORKSPACE_DIR_RE = re.compile(r"^(packages|extensions)/([a-z0-9._-]+)/")
KNOWN_TOP_PATHS = [
    *DOCS_OSS_PATHS,
    *GLOBAL_PATHS,
    *BACKEND_PATHS,
    *SNAPSHOT_PATHS,
    *CONTENT_PATHS,
    "web/*",
    "packages/*",
    "extensions/*",
    "scripts/*",
    "linear-services/*",
    "Dockerfile",
    "Dockerfile.shop",
    "docker-compose.shop.yml",
    ".github/oxlint-rule-baselines.json",
    ".github/labeler.yml",
    "zizmor.yml",
]

BOOL_KEYS = (
    "docs-only",
    "docs-oss",
    "release-database",
    "migrations-changed",
    "packages-changed",
    "scripts-changed",
    "web-changed",
    "web-content-changed",
    "web-full-format",
    "backend-changed",
    "backend-full-hermetic",
    "backend-sqlc",
    "backend-arch",
    "backend-openapi",
    "backend-erp-contracts",
    "erp-ratchet",
    "jobs-ratchet",
)

PIN_CONSUMERS = {
    "linear-browser-extension": set(),
    "linear-courses": {"web-changed", "web-content-changed"},
    "linear-encyclopedia": {"web-changed", "web-content-changed"},
    "linear-erp": {
        "web-changed",
        "backend-changed",
        "backend-full-hermetic",
        "backend-arch",
        "backend-erp-contracts",
        "erp-ratchet",
        "migrations-changed",
    },
    "linear-job": {
        "web-changed",
        "backend-changed",
        "backend-full-hermetic",
        "backend-arch",
        "jobs-ratchet",
    },
    "linear-memory-language": {"web-changed", "web-content-changed"},
    "linear-mobile": set(),
    "linear-private": set(),
}


def matching(patterns: list[str], path: str) -> bool:
    return any(fnmatchcase(path, pattern) for pattern in patterns)


def emit_full() -> tuple[dict[str, bool], str]:
    flags = {key: True for key in BOOL_KEYS}
    flags["docs-only"] = False
    return flags, "ALL"


def backend_tree(repo: Path, expected: str, allowed: list[str]) -> set[bytes]:
    if (
        git("rev-parse", "--verify", "HEAD^{commit}", cwd=repo).decode().strip()
        != expected
    ):
        raise ValueError("checkout differs from pinned commit")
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
) -> tuple[dict[str, bool], str, dict[str, dict[str, str]]]:
    flags = {key: False for key in BOOL_KEYS}
    flags["docs-only"] = True
    packages: set[str] = set()
    all_packages = False
    backend_pins: dict[str, dict[str, str]] = {}
    host_migrations = False
    host_backend = False

    paths = changed_paths(base)
    if not paths:
        return flags, "", {}

    for path in paths:
        is_doc = matching(DOC_PATHS, path)
        if matching(DOCS_OSS_PATHS, path):
            flags["docs-oss"] = True
        if is_doc:
            continue

        flags["docs-only"] = False

        if STANDALONE_ML_PYTHON.fullmatch(path):
            # Community setup's fast ML job tests these packages on the same PR events.
            continue

        if path in SNAPSHOT_PATHS:
            flags["release-database"] = True
            continue

        if path == PINS_PATH:
            for name, (before, after) in changed_pins(base).items():
                if name not in PIN_CONSUMERS:
                    full_flags, pkg_list = emit_full()
                    return full_flags, pkg_list, {}
                for flag in PIN_CONSUMERS[name]:
                    flags[flag] = True
                if name in {"linear-erp", "linear-job"}:
                    backend_pins[name] = {"before": before, "after": after}
            continue

        if matching(GLOBAL_PATHS, path):
            full_flags, pkg_list = emit_full()
            return full_flags, pkg_list, {}

        if path == ".github/oxlint-rule-baselines.json":
            flags["packages-changed"] = True
            all_packages = True
            continue

        if path in {".github/labeler.yml", "zizmor.yml"} or path.startswith(
            (".github/workflows/", ".github/actions/")
        ):
            flags["docs-oss"] = True
            continue

        if not matching(KNOWN_TOP_PATHS, path):
            full_flags, pkg_list = emit_full()
            return full_flags, pkg_list, {}

        if path.startswith(("backend/db/migrations/", "backend/shared/migrate/")):
            flags["migrations-changed"] = True
            flags["docs-oss"] = True
            host_migrations = True

        if path in {
            "scripts/check-migrations.sh",
            "scripts/portable/release-pins.mjs",
            "scripts/stage-release-dependencies.mjs",
        }:
            flags["release-database"] = True

        if path.startswith("web/"):
            flags["web-changed"] = True
            if matching(CONTENT_PATHS, path):
                flags["web-content-changed"] = True

        m = WORKSPACE_DIR_RE.match(path)
        if m:
            flags["packages-changed"] = True
            packages.add(f"{m.group(1)}/{m.group(2)}")
            if matching(CONTENT_PATHS, path):
                flags["web-content-changed"] = True

        if path.startswith("scripts/"):
            flags["scripts-changed"] = True
            if path.startswith("scripts/release/"):
                flags["web-changed"] = True

        if path.startswith("linear-services/") or path in {
            "Dockerfile",
            "Dockerfile.shop",
            "docker-compose.shop.yml",
        }:
            flags["web-changed"] = True

        if matching(BACKEND_PATHS, path) or path in {
            "scripts/migrate-db.sh",
            "packages/anim-animations/src/curated.generated.ts",
        }:
            flags["backend-changed"] = True
            host_backend = True
            if matching(BACKEND_FULL_HERMETIC_PATHS, path):
                flags["backend-full-hermetic"] = True
            if path.startswith("backend/db/") or path in {
                "backend/sqlc.yaml",
                "scripts/db/check-backend-sqlc.py",
            }:
                flags["backend-sqlc"] = True
            if path.startswith(
                (
                    "backend/internal/archtest/",
                    "backend/internal/domains/enterprise/erpbridge/",
                )
            ) or path in {"backend/go.mod", "backend/go.sum"}:
                flags["backend-arch"] = True
            if path.startswith(
                ("backend/internal/transport/", "backend/cmd/gen-api-types/")
            ) or path in {"scripts/check-openapi-drift.mjs", "backend/go.mod"}:
                flags["backend-openapi"] = True
            if path.startswith("backend/internal/domains/enterprise/erpbridge/"):
                flags["backend-erp-contracts"] = True
            if matching(CONTENT_PATHS, path):
                flags["web-content-changed"] = True

    comparisons = {
        name: pins
        for name, pins in backend_pins.items()
        if not host_backend or (name == "linear-erp" and not host_migrations)
    }
    if not plan_only and comparisons:
        ui_only = {name for name, pins in comparisons.items() if ui_only_pin(name, **pins)}
        if not host_migrations and "linear-erp" in ui_only:
            flags["migrations-changed"] = False
        if not host_backend and backend_pins.keys() <= ui_only:
            flags["backend-full-hermetic"] = False
            flags["backend-erp-contracts"] = False

    pkg_list = "ALL" if all_packages else " ".join(sorted(packages))
    return flags, pkg_list, comparisons


def main(base: str, plan_only: bool) -> None:
    try:
        flags, pkg_list, comparisons = select(base, plan_only)
    except (ValueError, OSError, subprocess.SubprocessError):
        print(
            "Using the full fast matrix because Git history or valid workspace pins are unavailable.",
            file=sys.stderr,
        )
        flags, pkg_list = emit_full()
        comparisons = {}
    if plan_only:
        print(f"pins={json.dumps(comparisons, separators=(',', ':'))}")
        return
    for key in BOOL_KEYS:
        print(f"{key}={str(flags[key]).lower()}")
    print(f"package-list={pkg_list}")


if __name__ == "__main__":
    main(sys.argv[1], "--plan" in sys.argv[2:])
