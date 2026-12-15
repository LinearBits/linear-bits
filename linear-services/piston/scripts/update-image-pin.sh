#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PAD_ROOT="$(cd "$ROOT/../.." && pwd)"
PIN_FILE="$ROOT/upstream-image.txt"
UPSTREAM_TAG="${PISTON_UPSTREAM_TAG:-ghcr.io/engineer-man/piston:latest}"
APPLY=false

if [[ ! "$UPSTREAM_TAG" =~ ^ghcr\.io/engineer-man/piston:[A-Za-z0-9._-]+$ ]]; then
  echo "PISTON_UPSTREAM_TAG must name a tag in ghcr.io/engineer-man/piston" >&2
  exit 1
fi

if [[ "${1:-}" == "--apply" ]]; then
  APPLY=true
elif [[ $# -ne 0 ]]; then
  echo "Usage: $0 [--apply]" >&2
  exit 1
fi

command -v docker >/dev/null 2>&1 || { echo "docker is required" >&2; exit 1; }
INSPECT="$(docker buildx imagetools inspect "$UPSTREAM_TAG")"
DIGEST="$(awk '$1 == "Digest:" { print $2; exit }' <<<"$INSPECT")"
if [[ ! "$DIGEST" =~ ^sha256:[a-f0-9]{64}$ ]]; then
  echo "Could not resolve an immutable digest for $UPSTREAM_TAG" >&2
  exit 1
fi

RESOLVED="ghcr.io/engineer-man/piston@$DIGEST"
CURRENT="$(tr -d '[:space:]' <"$PIN_FILE")"
echo "Current:  $CURRENT"
echo "Resolved: $RESOLVED"
if [[ "$APPLY" != true ]]; then
  [[ "$CURRENT" == "$RESOLVED" ]] || echo "Review upstream changes, then rerun with --apply."
  exit 0
fi
if [[ "$CURRENT" == "$RESOLVED" ]]; then
  "$ROOT/scripts/check-image-pin.sh"
  exit 0
fi

CURRENT="$CURRENT" RESOLVED="$RESOLVED" python3 - "$ROOT/Dockerfile" "$PAD_ROOT/docker-compose.yml" <<'PY'
import os
from pathlib import Path
import sys

old = os.environ["CURRENT"]
new = os.environ["RESOLVED"]
for raw in sys.argv[1:]:
    path = Path(raw)
    source = path.read_text()
    if source.count(old) != 1:
        raise SystemExit(f"expected exactly one current pin in {path}")
    path.write_text(source.replace(old, new))
PY
printf '%s\n' "$RESOLVED" >"$PIN_FILE"
"$ROOT/scripts/check-image-pin.sh"
echo "Pin updated. Review the image diff and run the runner smoke suite before deployment."
