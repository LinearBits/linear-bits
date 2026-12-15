#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PAD_ROOT="$(cd "$ROOT/../.." && pwd)"
PIN_FILE="$ROOT/upstream-image.txt"

[[ -f "$PIN_FILE" ]] || { echo "Missing $PIN_FILE" >&2; exit 1; }
PIN="$(tr -d '[:space:]' <"$PIN_FILE")"
if [[ ! "$PIN" =~ ^ghcr\.io/engineer-man/piston@sha256:[a-f0-9]{64}$ ]]; then
  echo "Piston image must be an immutable GHCR sha256 reference: $PIN" >&2
  exit 1
fi

grep -Fqx "FROM $PIN" "$ROOT/Dockerfile" || {
  echo "Dockerfile does not use $PIN" >&2
  exit 1
}
grep -Fq "image: $PIN" "$PAD_ROOT/docker-compose.yml" || {
  echo "docker-compose.yml does not use $PIN" >&2
  exit 1
}
grep -Fq 'upstream-image.txt' "$ROOT/scripts/linode-deploy.sh" || {
  echo "Linode deploy does not load the canonical image pin" >&2
  exit 1
}

# Digest pins use @sha256:… and must not match; catch any tag (`:3.1.1` moves as
# surely as `:latest`) or a bare untagged ref.
if grep -nE 'ghcr\.io/engineer-man/piston(:[A-Za-z0-9._-]+)?([[:space:]"'\'']|$)' \
  "$ROOT/Dockerfile" "$PAD_ROOT/docker-compose.yml" "$ROOT/scripts/linode-deploy.sh"; then
  echo "Mutable or untagged Piston runtime image reference found" >&2
  exit 1
fi

# Every reference must be the pin itself. The checks above only prove the pin
# appears once, so a second service or stage on another (stale) digest passed.
for file in "$ROOT/Dockerfile" "$PAD_ROOT/docker-compose.yml"; do
  while IFS= read -r ref; do
    [[ -z "$ref" || "$ref" == "$PIN" ]] && continue
    echo "$file references $ref, not the canonical pin $PIN" >&2
    exit 1
  done <<<"$(grep -oE 'ghcr\.io/engineer-man/piston[^[:space:]"'\'']*' "$file" || true)"
done

echo "Piston image pin ok: $PIN"
