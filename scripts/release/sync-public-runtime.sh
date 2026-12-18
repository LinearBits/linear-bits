#!/usr/bin/env bash
# Mirror the MIT animation runtime into a checkout of the public
# LinearBits/linear-runtime repository. The monorepo is the source of
# truth: package directories in the public checkout are replaced wholesale.
# The pack SDK now lives in the repo-internal @linearbits/sdk and is not mirrored.
# Usage: scripts/release/sync-public-runtime.sh <public-checkout-dir> [git-ref|--worktree]
set -euo pipefail

PUBLIC_DIR="${1:?usage: sync-public-runtime.sh <public-checkout-dir> [git-ref|--worktree]}"
REF="${2:-HEAD}"
PACKAGES=(anim-runtime)
REPO_ROOT="$(git rev-parse --show-toplevel)"

[ -f "$PUBLIC_DIR/package.json" ] || { echo "not a public SDK checkout: $PUBLIC_DIR" >&2; exit 1; }
PUBLIC_DIR="$(cd "$PUBLIC_DIR" && pwd)"

node -e '
  const { workspaces } = require(process.argv[1]);
  if (!Array.isArray(workspaces) || !workspaces.includes("packages/anim-runtime") || workspaces.includes("packages/plugin-sdk")) {
    console.error("Public runtime workspace metadata is stale. Update the mirror checkout before syncing.");
    process.exit(1);
  }
' "$PUBLIC_DIR/package.json"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
if [ "$REF" = "--worktree" ]; then
  mkdir -p "$STAGE/packages"
  for pkg in "${PACKAGES[@]}"; do
    # Copy tracked + untracked non-ignored files from the current worktree, skipping node_modules/dist.
    (
      cd "$REPO_ROOT"
      git ls-files -co --exclude-standard "packages/$pkg" | while IFS= read -r rel; do
        [ -f "$rel" ] || continue
        mkdir -p "$STAGE/$(dirname "$rel")"
        cp "$rel" "$STAGE/$rel"
      done
    )
  done
  SYNC_SOURCE="worktree"
else
  git -C "$REPO_ROOT" archive "$REF" "${PACKAGES[@]/#/packages/}" | tar -x -C "$STAGE"
  SYNC_SOURCE="$(git -C "$REPO_ROOT" rev-parse --short "$REF")"
fi

# Refuse to publish anything that looks like a credential or private host.
LEAK_RE='AKIA[0-9A-Z]{16}|sk_live_[0-9A-Za-z]{10,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----|postgres(ql)?://[^:/ ]+:[^@ ]+@|whsec_[A-Za-z0-9]{20,}|rlwy\.net|\.railway\.internal'
if grep -rIlE "$LEAK_RE" "$STAGE"; then
  echo "refusing to sync: credential-like content in the files above" >&2
  exit 1
fi

# Keep the platform's workspace aliases out of the public package copies.
node --input-type=module - "$STAGE/packages" <<'NODE'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const extensions = new Set(['.json', '.md', '.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs']);
for (const entry of readdirSync(process.argv[2], { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !extensions.has(extname(entry.name))) continue;

  const path = join(entry.parentPath ?? entry.path, entry.name);
  const source = readFileSync(path, 'utf8');
  const published = source.replace(
    /@linear-anim\/runtime(?![a-zA-Z0-9_-]|\.[a-zA-Z0-9._-])/g,
    '@linearbits/runtime',
  );
  if (published !== source) writeFileSync(path, published);
}
NODE

# The public package may only depend on public npm packages.
for pkg in "${PACKAGES[@]}"; do
  node -e '
    const p = require(process.argv[1]);
    const allowed = new Set(["@linearbits/runtime"]);
    const all = { ...p.dependencies, ...p.peerDependencies, ...p.optionalDependencies };
    const bad = Object.keys(all).filter((n) => /^@(linear-pad|linear-anim|linearbits)\//.test(n) && !allowed.has(n));
    const expected = "@linearbits/runtime";
    if (p.name !== expected) bad.push(`expected public package name ${expected}`);
    if (p.private) bad.push("package is marked private");
    if (bad.length) { console.error(`${p.name}: ${bad.join(", ")}`); process.exit(1); }
  ' "$STAGE/packages/$pkg/package.json" "$pkg"
done

# Packages no longer mirrored (the pack SDK merged into the internal @linearbits/sdk).
for retired in plugin-sdk; do
  rm -rf "$PUBLIC_DIR/packages/$retired"
done

for pkg in "${PACKAGES[@]}"; do
  rm -rf "$PUBLIC_DIR/packages/$pkg"
  mkdir -p "$PUBLIC_DIR/packages"
  cp -R "$STAGE/packages/$pkg" "$PUBLIC_DIR/packages/$pkg"
done

(cd "$PUBLIC_DIR" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund >/dev/null)
echo "[ok] synced ${PACKAGES[*]} from ${SYNC_SOURCE} into $PUBLIC_DIR"
