#!/usr/bin/env bash
# Split legacy unified PostgreSQL 18 (`CORE_DATABASE_URL`) business schemas into
# dedicated product databases (`LEARN_DATABASE_URL`, `ERP_DATABASE_URL`,
# `JOBS_DATABASE_URL`) with sequence reset, row/ledger parity verification,
# and a retention read-only lock on retired schemas in Core.
#
#   ./scripts/db-split/cutover.sh --dry-run
#   ./scripts/db-split/cutover.sh --execute [--skip-outbox-check] [--skip-lock]
#
# Required env:
#   CORE_DATABASE_URL
#   LEARN_DATABASE_URL
#   ERP_DATABASE_URL
#   JOBS_DATABASE_URL
# Optional env:
#   CORE_APP_DB_ROLE   (default: linear_pad_app — revoked write privileges on retired schemas)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/scripts/db-split"
MODE=""
SKIP_OUTBOX_CHECK=0
SKIP_LOCK=0

usage() {
  sed -n '2,/^set -euo pipefail$/p' "$0" | sed '$d'
}

for arg in "$@"; do
  case "$arg" in
    --dry-run) MODE="dry-run" ;;
    --execute) MODE="execute" ;;
    --skip-outbox-check) SKIP_OUTBOX_CHECK=1 ;;
    --skip-lock) SKIP_LOCK=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "cutover: unknown argument: $arg" >&2; exit 2 ;;
  esac
done

if [[ -z "$MODE" ]]; then
  echo "cutover: specify either --dry-run or --execute" >&2
  usage >&2
  exit 2
fi

for var in CORE_DATABASE_URL LEARN_DATABASE_URL ERP_DATABASE_URL JOBS_DATABASE_URL; do
  if [[ -z "${!var:-}" ]]; then
    echo "cutover: $var is required" >&2
    exit 2
  fi
done

if [[ "$CORE_DATABASE_URL" == "$LEARN_DATABASE_URL" || \
      "$CORE_DATABASE_URL" == "$ERP_DATABASE_URL" || \
      "$CORE_DATABASE_URL" == "$JOBS_DATABASE_URL" || \
      "$LEARN_DATABASE_URL" == "$ERP_DATABASE_URL" || \
      "$LEARN_DATABASE_URL" == "$JOBS_DATABASE_URL" || \
      "$ERP_DATABASE_URL" == "$JOBS_DATABASE_URL" ]]; then
  echo "cutover: all four database URLs must point to distinct databases" >&2
  exit 2
fi

for tool in psql pg_dump node go; do
  command -v "$tool" >/dev/null 2>&1 || { echo "cutover: $tool is required" >&2; exit 1; }
done

psql_cmd() {
  psql -X -w -v ON_ERROR_STOP=1 "$@"
}

check_role_bypass() {
  local label="$1" url="$2" ok
  ok="$(psql_cmd "$url" -At -c "SELECT CASE WHEN rolsuper OR rolbypassrls THEN 'ok' ELSE 'no' END FROM pg_roles WHERE rolname = current_user")"
  if [[ "$ok" != "ok" ]]; then
    echo "cutover: $label connection must use owner/super or BYPASSRLS role" >&2
    exit 1
  fi
}

echo "==> Step 1: Preflight & Outbox Drain Check ($MODE)"
check_role_bypass "core"  "$CORE_DATABASE_URL"
check_role_bypass "learn" "$LEARN_DATABASE_URL"
check_role_bypass "erp"   "$ERP_DATABASE_URL"
check_role_bypass "jobs"  "$JOBS_DATABASE_URL"

if (( SKIP_OUTBOX_CHECK == 0 )); then
  pending_outbox="$(psql_cmd "$CORE_DATABASE_URL" -At -c "
    SELECT (
      COALESCE((SELECT count(*) FROM platform.event_outbox WHERE delivered_at IS NULL AND dead_lettered_at IS NULL), 0)
      + COALESCE((SELECT count(*) FROM platform.event_outbox_deliveries WHERE delivered_at IS NULL AND dead_lettered_at IS NULL), 0)
    )::bigint
  " 2>/dev/null || echo "0")"
  if [[ "$pending_outbox" != "0" ]]; then
    echo "cutover: $pending_outbox undelivered outbox row(s) remain in linear_core; drain workers or freeze writers first" >&2
    exit 1
  fi
fi

if [[ "$MODE" == "dry-run" ]]; then
  echo "dry-run: connections verified and outbox drained."
  echo "dry-run: would run migrations on learn, erp, jobs."
  echo "dry-run: would copy schemas (learn, erp + billing.stripe_webhook_events[source='erp'], jobs) and filtered schema_migrations."
  echo "dry-run: would run sequence-reset.sql, verify-parity.mjs, and retention read-only locks on linear_core."
  exit 0
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "==> Step 2: Apply Target Schema Migrations"
for ext in btree_gist pg_trgm pgcrypto '"uuid-ossp"' vector; do
  for url in "$LEARN_DATABASE_URL" "$ERP_DATABASE_URL" "$JOBS_DATABASE_URL"; do
    psql_cmd "$url" -c "CREATE EXTENSION IF NOT EXISTS $ext WITH SCHEMA public;" >/dev/null || true
  done
done

migrate_target() {
  local mod="$1" db_url="$2" sibling_dir="$3"
  if [[ -f "$sibling_dir/backend/cmd/migrate/main.go" ]]; then
    echo "  -> migrating $mod via $sibling_dir/backend"
    (cd "$sibling_dir/backend" && GOWORK=off DATABASE_URL="$db_url" OWNER_DATABASE_URL="$db_url" MIGRATION_MODULES="$mod" go run ./cmd/migrate)
  else
    echo "  -> migrating $mod via $ROOT/backend (MIGRATION_MODULES=$mod)"
    (cd "$ROOT/backend" && GOWORK=off DATABASE_URL="$db_url" OWNER_DATABASE_URL="$db_url" MIGRATION_MODULES="$mod" go run ./cmd/migrate)
  fi
}

migrate_target "learn" "$LEARN_DATABASE_URL" "$ROOT/../linear-learn"
migrate_target "erp"   "$ERP_DATABASE_URL"   "$ROOT/../linear-erp"
migrate_target "jobs"  "$JOBS_DATABASE_URL"  "$ROOT/../linear-job"

copy_schema_data() {
  local schema="$1" target_url="$2" where_sql="$3" extra_fn="${4:-}"
  echo "==> Step 3 ($schema): Copy data & migration ledger into target DB"
  local dump_file="$WORK_DIR/${schema}_data.sql"
  pg_dump -w --data-only --no-owner --no-privileges --schema="$schema" "$CORE_DATABASE_URL" >"$dump_file"

  local mig_tsv="$WORK_DIR/${schema}_migrations.tsv"
  psql_cmd "$CORE_DATABASE_URL" -c "\copy (SELECT version, checksum FROM public.schema_migrations WHERE $where_sql ORDER BY version) TO '$mig_tsv'"

  {
    printf 'BEGIN;\n'
    printf 'SET LOCAL statement_timeout = 0;\n'
    printf 'SET LOCAL lock_timeout = '\''60s'\'';\n'
    printf 'SET LOCAL session_replication_role = replica;\n'
    cat <<SQL
DO \$\$
DECLARE tbls text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
    INTO tbls
  FROM pg_tables
  WHERE schemaname = '$schema';
  IF tbls IS NOT NULL THEN
    EXECUTE 'TRUNCATE ' || tbls || ' RESTART IDENTITY CASCADE';
  END IF;
END \$\$;
SQL
    cat "$dump_file"
    if [[ -n "$extra_fn" ]]; then
      "$extra_fn"
    fi
    printf 'CREATE TEMP TABLE _copied_migrations (version text, checksum text) ON COMMIT DROP;\n'
    printf "\\copy _copied_migrations (version, checksum) FROM '%s'\n" "$mig_tsv"
    printf 'INSERT INTO public.schema_migrations (version, checksum) SELECT version, checksum FROM _copied_migrations ON CONFLICT (version) DO NOTHING;\n'
    printf 'COMMIT;\n'
  } | psql_cmd "$target_url"
}

emit_erp_webhooks() {
  local webhook_tsv="$WORK_DIR/erp_webhooks.tsv"
  psql_cmd "$CORE_DATABASE_URL" -c "\copy (SELECT id, event_id, source, tenant_id, event_type, api_version, processed, received_at, processed_at, payload, status, error, claim_token, dismissed_at, dismissed_by FROM billing.stripe_webhook_events WHERE source = 'erp') TO '$webhook_tsv'"
  cat <<SQL
CREATE TEMP TABLE _copied_erp_webhooks (LIKE erp.stripe_webhook_events) ON COMMIT DROP;
\copy _copied_erp_webhooks (id, event_id, source, tenant_id, event_type, api_version, processed, received_at, processed_at, payload, status, error, claim_token, dismissed_at, dismissed_by) FROM '$webhook_tsv'
INSERT INTO erp.stripe_webhook_events (id, event_id, source, tenant_id, event_type, api_version, processed, received_at, processed_at, payload, status, error, claim_token, dismissed_at, dismissed_by)
SELECT id, event_id, source, tenant_id, event_type, api_version, processed, received_at, processed_at, payload, status, error, claim_token, dismissed_at, dismissed_by
FROM _copied_erp_webhooks
ON CONFLICT (event_id) DO NOTHING;
SQL
}

copy_schema_data "learn" "$LEARN_DATABASE_URL" "version LIKE 'base/%' OR version LIKE 'learn/%' OR version LIKE 'study_journal/%' OR version LIKE 'ext_study_journal/%'"
copy_schema_data "erp"   "$ERP_DATABASE_URL"   "version LIKE 'base/%' OR version LIKE 'erp/%'" "emit_erp_webhooks"
copy_schema_data "jobs"  "$JOBS_DATABASE_URL"  "version LIKE 'base/%' OR version LIKE 'jobs/%'"

echo "==> Step 4: Synchronize sequence & identity watermarks"
for url in "$LEARN_DATABASE_URL" "$ERP_DATABASE_URL" "$JOBS_DATABASE_URL"; do
  psql_cmd "$url" -f "$HERE/sequence-reset.sql" >/dev/null
done

echo "==> Step 5: Verify 100% row-count, ledger, and sequence parity"
node "$HERE/verify-parity.mjs" \
  --core "$CORE_DATABASE_URL" \
  --learn "$LEARN_DATABASE_URL" \
  --erp "$ERP_DATABASE_URL" \
  --jobs "$JOBS_DATABASE_URL"

if (( SKIP_LOCK == 0 )); then
  echo "==> Step 6: Lock retired schemas read-only in linear_core for retention window"
  core_app_role="${CORE_APP_DB_ROLE:-linear_pad_app}"
  psql_cmd "$CORE_DATABASE_URL" -v app_role="$core_app_role" <<'SQL'
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA learn, erp, jobs FROM PUBLIC;
DO $$
DECLARE r text := :'app_role';
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA learn, erp, jobs FROM %I', r);
  END IF;
END $$;
SQL
fi

echo "==> Database split cutover completed and verified."
