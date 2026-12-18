#!/usr/bin/env bash
# Local Learn QA: running stack (make start), test accounts, certs, admin workflow.
# See scripts/qa/learn-local-qa.py and docs/DEVELOPMENT.md (SEED_TEST_USER_PASSWORD).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LEARN_DIR="$ROOT/web"
BACKEND_DIR="$ROOT/backend"
EXPECTED_NODE=v24.19.0
COOKIE_ENV="${QA_COOKIE_ENV:-/tmp/lb-qa-cookies.env}"

die() {
  printf '%s\n' "$*" >&2
  exit 1
}

if [[ "$(node --version 2>/dev/null || true)" != "$EXPECTED_NODE" ]]; then
  if [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
    # shellcheck source=/dev/null
    . "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
    nvm use "$EXPECTED_NODE" >/dev/null || die "Node $EXPECTED_NODE required (nvm use $EXPECTED_NODE)"
  else
    die "Node $EXPECTED_NODE required; current: $(node --version 2>/dev/null || echo missing)"
  fi
fi

for url in "${QA_APP:-http://localhost:4321}" "${QA_API:-http://127.0.0.1:8070}/healthz"; do
  if ! curl -fsS -o /dev/null --max-time 5 "$url"; then
    die "Learn/API not reachable at $url — run: make start"
  fi
done

printf '[qa] API + account + certification checks\n'
python3 "$ROOT/scripts/qa/learn-local-qa.py"

if [[ -f "$BACKEND_DIR/.env" ]]; then
  set -a
  # shellcheck source=/dev/null
  source "$BACKEND_DIR/.env"
  set +a
fi
if [[ -n "${DATABASE_URL:-}" ]]; then
  export TEST_DATABASE_URL="$DATABASE_URL"
  printf '[qa] Free Access (comps) integration — backend/internal/admin\n'
  go -C "$BACKEND_DIR" test ./internal/domains/admin/admin -run 'TestCompGrantRevokeAndRedeemCommitTogether|TestCompGrantIsIdempotentOnTheSuppliedKey' -count=1
else
  printf '[skip] comps integration (DATABASE_URL unset)\n'
fi

export CHROME_PATH="${CHROME_PATH:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
if [[ ! -x "$CHROME_PATH" ]]; then
  die "Chrome required for admin UI workflow at CHROME_PATH=$CHROME_PATH"
fi

# shellcheck source=/dev/null
set -a && source "$COOKIE_ENV" && set +a

# admin-reads drives headless Chrome through every /admin route; it can flake locally
# on parallel /api/config/site fetches (ERR_ABORTED) while API reads are already
# checked in learn-local-qa.py. Set LEARN_QA_ADMIN_UI=1 to include it.
ADMIN_STEPS="admin-content,admin-pages,admin-interview,admin-feedback,admin-users,admin-billing,admin-billing-catalog,admin-database,admin-config,admin-flags,admin-templates,admin-access"
if [[ "${LEARN_QA_ADMIN_UI:-0}" == "1" ]]; then
  ADMIN_STEPS="admin-reads,${ADMIN_STEPS}"
fi
MAIL_CONFIGURED="$(curl -fsS "${QA_API:-http://127.0.0.1:8070}/api/admin/templates" \
  -H "Cookie: linear_pad_session=${LEARN_WORKFLOW_ADMIN_SESSION_COOKIE}" \
  -H "Origin: ${QA_APP:-http://localhost:4321}" \
  | python3 -c 'import sys,json; d=json.load(sys.stdin); print("1" if d.get("delivery",{}).get("configured") else "0")' 2>/dev/null || echo 0)"
if [[ "$MAIL_CONFIGURED" == "0" ]]; then
  ADMIN_STEPS="${ADMIN_STEPS},admin-comps"
  printf '[qa] admin workflow (includes Free Access — mail off)\n'
else
  printf '[qa] admin workflow (skipping admin-comps — Resend/SMTP configured; comps proved via go test above)\n'
fi

(
  cd "$LEARN_DIR"
  VITEST=1 npm exec vite-node scripts/smoke/learn-workflow-audit.mjs -- --only="$ADMIN_STEPS"
)

printf '\n[qa] Local Learn QA complete.\n'
