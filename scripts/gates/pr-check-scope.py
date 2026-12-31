"""Select Fast PR checks for the diff against a specific Git commit."""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from fnmatch import fnmatchcase
from pathlib import Path

PINS_PATH = ".github/workspace-revisions.json"
SHA = re.compile(r"[0-9a-f]{40}")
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
}
ALL_LANES = set(LANE_PATHS)

# The checkout-workspace inputs in pr-checks.yml define which jobs consume each sibling.
WEB_LANES = {"shared-anim", "learn-ext", "content-pipeline", "learn-web", "learn-detached-ml"}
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


def git(*args: str, cwd: Path | None = None) -> bytes:
    return subprocess.check_output(["git", *args], cwd=cwd, stderr=subprocess.DEVNULL, timeout=60)


def changed_paths(base: str, head: str, cwd: Path | None = None) -> list[str]:
    # Account for both endpoints of renames, including paths containing tabs/newlines.
    paths = git(
        "diff",
        "--no-renames",
        "--ignore-submodules=none",
        "--name-only",
        "-z",
        base,
        head,
        "--",
        cwd=cwd,
    )
    return os.fsdecode(paths).split("\0")[:-1]


def unique_keys(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate workspace pin")
    return result


def pins_at(revision: str) -> dict[str, str]:
    pins = json.loads(git("show", f"{revision}:{PINS_PATH}"), object_pairs_hook=unique_keys)
    if not isinstance(pins, dict) or pins.keys() != PIN_LANES.keys():
        raise ValueError("workspace pin set changed or is unrecognized")
    if not all(
        isinstance(value, str) and SHA.fullmatch(value) and value != "0" * 40
        for value in pins.values()
    ):
        raise ValueError("invalid workspace pin")
    return pins


def matching(patterns: list[str], path: str) -> bool:
    return any(fnmatchcase(path, pattern) for pattern in patterns)


def select(base: str) -> tuple[bool, set[str], dict[str, str]]:
    if not SHA.fullmatch(base) or base == "0" * 40:
        return False, ALL_LANES, {}

    host_lanes: set[str] = set()
    pin_lanes: set[str] = set()
    integration_pin_bases = {}
    docs_only = True
    for path in changed_paths(base, "HEAD"):
        if matching(DOC_PATHS, path):
            continue
        docs_only = False
        if path == PINS_PATH:
            before, after = pins_at(base), pins_at("HEAD")
            for name, lanes in PIN_LANES.items():
                if before[name] != after[name]:
                    pin_lanes.update(lanes)
                    if "backend-full" in lanes:
                        integration_pin_bases[name] = before[name]
            continue
        if matching(GLOBAL_PATHS, path):
            return False, ALL_LANES, {}
        affected = {lane for lane, patterns in LANE_PATHS.items() if matching(patterns, path)}
        if not affected:
            return False, ALL_LANES, {}
        host_lanes.update(affected)
    if "backend-full" in host_lanes:
        integration_pin_bases.clear()
    return docs_only, host_lanes | pin_lanes, integration_pin_bases


def needs_integration(pin_bases: str) -> bool:
    if not pin_bases:
        return True
    bases = json.loads(pin_bases, object_pairs_hook=unique_keys)
    if not isinstance(bases, dict) or not bases or not bases.keys() <= {"linear-erp", "linear-job"}:
        return True
    pins = pins_at("HEAD")
    for name, old in bases.items():
        if not isinstance(old, str) or not SHA.fullmatch(old) or old == pins[name]:
            return True
        repo = Path("..") / name
        head = git("rev-parse", "--verify", "HEAD", cwd=repo).decode().strip()
        if (
            head != pins[name]
            or git("rev-parse", "--verify", f"{old}^{{commit}}", cwd=repo).decode().strip() != old
        ):
            return True
        # JSON/data, seed inputs, tooling and generated API contracts require the integration lane.
        # ERP's Go tests also read .ts contracts; restrict plain TS to the Jobs shell.
        ui_paths = ["docs/*.md", "web/*.tsx", "web/*.css"]
        if name == "linear-job":
            ui_paths.append("web/apps/jobs/shell/*.ts")
        if any(not matching(ui_paths, path) for path in changed_paths(old, head, repo)):
            return True
    return False


def main(base: str) -> None:
    try:
        docs_only, selected, pin_bases = select(base)
    except (ValueError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
        print(
            "Using the full matrix because Git history or valid workspace pins are unavailable.",
            file=sys.stderr,
        )
        docs_only, selected, pin_bases = False, ALL_LANES, {}
    print(f"integration-pin-bases={json.dumps(pin_bases, separators=(',', ':'))}")
    print(f"docs-only={str(docs_only).lower()}")
    for lane in LANE_PATHS:
        print(f"{lane}={str(lane in selected).lower()}")


if __name__ == "__main__":
    if sys.argv[1] == "--backend-integration":
        try:
            required = needs_integration(os.environ.get("INTEGRATION_PIN_BASES", ""))
        except (ValueError, OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
            print(
                "Running backend integration because the sibling comparison is unavailable.",
                file=sys.stderr,
            )
            required = True
        if not required:
            print(
                "Skipping backend integration after verifying the sibling UI diff.", file=sys.stderr
            )
        print(f"required={str(required).lower()}")
    else:
        main(sys.argv[1])
