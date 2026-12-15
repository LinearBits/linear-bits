#!/usr/bin/env bash
# One-time runtime install for a running Piston instance.
# Usage: ./install-runtimes.sh [base-url]   (default: http://localhost:2000)
set -euo pipefail

BASE_URL="${1:-http://localhost:2000}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
. "$SCRIPT_DIR/../runtime-versions.env"

runtime_specs=(
  "go=$PISTON_GO_VERSION"
  "java=$PISTON_JAVA_VERSION"
  "python=$PISTON_PYTHON_VERSION"
  "typescript=$PISTON_TYPESCRIPT_VERSION"
)

for spec in "${runtime_specs[@]}"; do
  lang="${spec%%=*}"
  version="${spec#*=}"
  echo "==> Ensuring $lang $version..."
  body="$(mktemp)"
  # Bounded: a wedged Piston otherwise hangs the install (and a release) forever.
  # A package download + unpack legitimately takes minutes.
  code="$(curl -sS --connect-timeout 10 --max-time 900 -o "$body" -w '%{http_code}' -X POST "$BASE_URL/api/v2/packages" \
    -H 'Content-Type: application/json' \
    -d "{\"language\":\"$lang\",\"version\":\"$version\"}" || true)"
  message="$(python3 -c 'import json,sys
try:
  print(json.load(open(sys.argv[1])).get("message", ""))
except Exception:
  print("")' "$body")"
  if [[ "$code" != 200 && "$code" != 201 && "$message" != "Already installed" ]]; then
    echo "Failed installing $lang $version (HTTP $code): $(cat "$body")" >&2
    rm -f "$body"
    exit 1
  fi
  rm -f "$body"
done

echo "==> Verifying installed runtime contract..."
curl -sf --connect-timeout 10 --max-time 30 "$BASE_URL/api/v2/runtimes" | python3 "$SCRIPT_DIR/check-runtime-contract.py"
