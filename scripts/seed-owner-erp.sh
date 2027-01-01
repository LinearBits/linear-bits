#!/usr/bin/env bash
# Idempotently ingest the private-repo LINEARBITS owner ERP workspace
# (NOOR-SHOP, TOTSY-JOY, LB-PLATFORM, products, modules, and operational data)
# into a local loopback PostgreSQL database.
#
# Skips cleanly when ../linear-erp or ../linear-private is absent (e.g. OSS
# checkouts), when ERP migrations are not applied yet, or when both owner shop
# companies already hold seeded products (pass --force to re-run).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    -h|--help)
      printf 'usage: %s [--force]\n' "$0"
      exit 0
      ;;
    *)
      printf 'seed-owner-erp: unknown argument: %s\n' "$arg" >&2
      exit 2
      ;;
  esac
done

ERP_BACKEND="$ROOT/../linear-erp/backend"
PRIVATE_ROOT="${LINEARBITS_PRIVATE_ROOT:-$ROOT/../linear-private}"
PRIVATE_SEED_DATA="$PRIVATE_ROOT/linear-erp/backend/db/seed/data"
OWNER_BUNDLE="$PRIVATE_SEED_DATA/tenants/LINEARBITS"

if [[ ! -d "$ERP_BACKEND/cmd/seed" ]] || [[ ! -d "$OWNER_BUNDLE" ]]; then
  exit 0
fi

db_url="${DATABASE_URL:-}"
if [[ -z "$db_url" && -f "$ROOT/backend/.env" ]]; then
  db_url="$(python3 -c '
import sys
for line in open(sys.argv[1]):
    s = line.strip()
    if s and not s.startswith("#") and s.startswith("DATABASE_URL="):
        v = s.split("=", 1)[1].strip().strip("\"\x27")
        print(v)
        break
' "$ROOT/backend/.env")"
fi

if [[ -z "$db_url" ]]; then
  exit 0
fi

# Safety gate: never run against a non-loopback database.
DATABASE_URL="$db_url" node --input-type=module -e '
  const u = URL.parse(process.env.DATABASE_URL);
  const ok = u && ["postgres:", "postgresql:"].includes(u.protocol) &&
    ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  process.exitCode = ok ? 0 : 1;
' || {
  printf 'seed-owner-erp: refusing non-loopback DATABASE_URL\n' >&2
  exit 0
}

if ! command -v psql >/dev/null 2>&1; then
  printf 'seed-owner-erp: psql not found; skipping owner ERP seed check\n' >&2
  exit 0
fi

# Confirm ERP schema is migrated.
has_erp="$(psql "$db_url" -Atq -c "SELECT to_regclass('erp.companies') IS NOT NULL" 2>/dev/null || echo f)"
if [[ "$has_erp" != "t" ]]; then
  exit 0
fi

# Fast idempotency check: skip when LINEARBITS already has both NOOR-SHOP and TOTSY-JOY with products.
if [[ "$FORCE" -eq 0 ]]; then
  ready="$(psql "$db_url" -Atq -c "
    SELECT CASE WHEN (
      SELECT count(*) FROM erp.companies c
       WHERE c.tenant_id = '3fe04af4-c111-55e1-950d-90b8d9fd3534'::uuid
         AND c.code IN ('NOOR-SHOP', 'TOTSY-JOY')
         AND c.deleted_at IS NULL
         AND EXISTS (SELECT 1 FROM erp.products p WHERE p.company_id = c.id::text)
    ) = 2 THEN 't' ELSE 'f' END
  " 2>/dev/null || echo f)"
  if [[ "$ready" == "t" ]]; then
    exit 0
  fi
fi

printf 'seed-owner-erp: ingesting private LINEARBITS owner workspace (NOOR-SHOP & TOTSY-JOY)...\n'
seed_pw="${SEED_DEV_USER_PASSWORD:-$(openssl rand -hex 16)}"

(
  cd "$ERP_BACKEND"
  GOWORK=off \
    APP_ENV=development \
    DATABASE_URL="$db_url" \
    SEED_PROFILE=development \
    SEED_DATA_DIR="$ERP_BACKEND/db/seed/data" \
    SEED_PRIVATE_DATA_DIR="$PRIVATE_SEED_DATA" \
    SEED_DEV_USER_PASSWORD="$seed_pw" \
    SEED_SKIP_BACKUP=1 \
    go run ./cmd/seed --no-backup
)

counts="$(psql "$db_url" -Atq -c "
  SELECT c.code || '=' || count(p.id)
    FROM erp.companies c
    LEFT JOIN erp.products p ON p.company_id = c.id::text
   WHERE c.tenant_id = '3fe04af4-c111-55e1-950d-90b8d9fd3534'::uuid
     AND c.code IN ('NOOR-SHOP', 'TOTSY-JOY', 'LB-PLATFORM')
   GROUP BY c.code
   ORDER BY c.code
")"
printf 'seed-owner-erp: ready (%s)\n' "$(echo "$counts" | tr '\n' ' ' | sed 's/[[:space:]]*$//')"
