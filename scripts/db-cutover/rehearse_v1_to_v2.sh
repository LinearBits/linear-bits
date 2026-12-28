#!/usr/bin/env bash
# Rehearse the v1 -> v2 database schema cutover end to end on disposable PG18 databases.
#
#   ./scripts/db-cutover/rehearse_v1_to_v2.sh [--keep]
#
# Can run against an already-running local PG18 instance via CUTOVER_ADMIN_URL
# (e.g. postgres://postgres@localhost:54339/postgres?sslmode=disable) and an existing
# v1 reference database CUTOVER_V1_DB (default creates fresh from git CUTOVER_V1_REF),
# OR starts native PG18 via scripts/db/test-postgres.sh automatically.
#
# Steps:
#   1. Provisions/connects PostgreSQL 18 and prepares a populated v1 database (migrated from
#      CUTOVER_V1_REF + loaded with scripts/db-cutover/fixtures/v1_fixture.sql).
#   2. Takes a pg_dump of the v1 database and restores it into a fresh target database.
#   3. Runs scripts/db-cutover/prepare_v1_schemas.sql on the target database.
#   4. Applies v2 modular migrations via backend/cmd/migrate (MIGRATION_MODULES=all).
#   5. Runs scripts/db-cutover/v1_to_v2.sql to migrate all rows across schemas/splits.
#   6. Runs scripts/db-cutover/verify_v2.sql and scripts/db/db-schema-audit.sql.
#   7. Cleans up disposable databases/instance unless --keep is passed.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/scripts/db-cutover"
out_root="${CUTOVER_OUT_DIR:-$ROOT/.local/db-cutover}"
KEEP=0
for arg in "$@"; do
  case "$arg" in
    --keep) KEEP=1 ;;
    -h|--help) sed -n '2,/^set -euo pipefail$/p' "$0" | sed '$d'; exit 0 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

PLATFORM_ADMIN_EMAIL="${PLATFORM_ADMIN_EMAIL:-platform-admin@linearbits.com}"
PLATFORM_ADMIN_DOMAIN="${PLATFORM_ADMIN_DOMAIN:-linearbits.com}"
V1_DB="${CUTOVER_V1_DB:-cutover_v1_src_$$}"
TARGET_DB="${CUTOVER_TARGET_DB:-cutover_v2_tgt_$$}"
V1_REF="${CUTOVER_V1_REF:-}"

for database in "$V1_DB" "$TARGET_DB"; do
  if [[ ! "$database" =~ ^[a-z][a-z0-9_]{0,62}$ ]] ||
     [[ "$database" == postgres || "$database" == template0 || "$database" == template1 ]]; then
    echo "rehearse_v1_to_v2: disposable database name required: $database" >&2
    exit 2
  fi
done
if [[ "$V1_DB" == "$TARGET_DB" ]]; then
  echo "rehearse_v1_to_v2: source and target database names must differ" >&2
  exit 2
fi

source "$ROOT/scripts/db/test-postgres.sh"
test_postgres_select

PG_BIN="${LINEAR_TEST_POSTGRES_BIN:-${test_postgres_bin:-}}"
if [[ -n "$PG_BIN" ]]; then
  PATH="$PG_BIN:$PATH"
fi

for tool in git go psql pg_dump pg_restore pg_isready; do
  command -v "$tool" >/dev/null 2>&1 || { echo "rehearse_v1_to_v2: $tool is required" >&2; exit 1; }
done

umask 077
mkdir -p "$out_root"
OUT="$(mktemp -d "$(cd "$out_root" && pwd -P)/v1-to-v2.$(date -u +%Y%m%dT%H%M%SZ).XXXXXX")"
printf '{}\n' > "$OUT/empty-secrets.yaml"
PGPASSFILE="$OUT/pgpass"
v1_worktree="$OUT/v1-src"
started_native=0
TIMINGS=()
step_no=0

isolated() {
  env -i PATH="$PATH" HOME="$HOME" TMPDIR="${TMPDIR:-/tmp}" GOWORK=off APP_ENV=development \
    PGPASSFILE="$PGPASSFILE" PGCONNECT_TIMEOUT=5 SECRETS_YAML_PATH="$OUT/empty-secrets.yaml" \
    PLATFORM_ADMIN_EMAIL="$PLATFORM_ADMIN_EMAIL" PLATFORM_ADMIN_DOMAIN="$PLATFORM_ADMIN_DOMAIN" "$@"
}

db_psql() {
  isolated psql -X -w "$@"
}

run_step() {
  local name="$1"; shift
  step_no=$((step_no + 1))
  local log; log="$(printf '%s/%02d-%s.log' "$OUT" "$step_no" "$name")"
  local started; started=$(date +%s)
  printf '==> %-28s' "$name"
  if "$@" >"$log" 2>&1; then
    local secs=$(( $(date +%s) - started ))
    printf 'ok   %4ss\n' "$secs"
    TIMINGS+=("$(printf '%-28s %5ss' "$name" "$secs")")
  else
    local secs=$(( $(date +%s) - started ))
    printf 'FAIL %4ss  (see %s)\n' "$secs" "$log"
    tail -50 "$log" >&2
    exit 1
  fi
}

cleanup() {
  local status=$?
  trap - EXIT
  if (( KEEP )); then
    echo "kept: databases $V1_DB and $TARGET_DB, rehearsal dir $OUT"
    exit "$status"
  fi
  if [[ -e "$v1_worktree/.git" ]]; then
    git -C "$ROOT" worktree remove --force "$v1_worktree" || status=1
  fi
  if [[ -n "${ADMIN_URL:-}" ]]; then
    if [[ -z "${CUTOVER_PREEXISTING_V1:-}" ]]; then
      db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$V1_DB\" WITH (FORCE)" >/dev/null 2>&1 || true
    fi
    db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$TARGET_DB\" WITH (FORCE)" >/dev/null 2>&1 || true
  fi
  if (( started_native )); then
    test_postgres_stop_native || status=1
    if [[ "${test_postgres_data:-}" == "$OUT/postgres-data" ]]; then
      rm -rf -- "$test_postgres_data"
    fi
  fi
  if [[ -f "$PGPASSFILE" ]]; then
    unlink "$PGPASSFILE"
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

postgres_up() {
  if [[ -n "${CUTOVER_ADMIN_URL:-}" ]]; then
    ADMIN_URL="$CUTOVER_ADMIN_URL"
    local base="${ADMIN_URL%/*}"
    local query=""
    if [[ "$ADMIN_URL" == *"?"* ]]; then
      query="?${ADMIN_URL#*\?}"
    fi
    V1_URL="${base}/${V1_DB}${query}"
    TARGET_URL="${base}/${TARGET_DB}${query}"
    pg_isready -d "$ADMIN_URL" >/dev/null
    return 0
  fi

  local pg_user=cutover
  local pg_pass
  pg_pass="$(openssl rand -hex 24)"
  test_postgres_start_native "$OUT" "$pg_user" "$pg_pass" "$V1_DB" || return 1
  started_native=1
  printf '127.0.0.1:%s:*:%s:%s\n' "$test_postgres_port" "$pg_user" "$pg_pass" > "$PGPASSFILE"
  local url="postgres://${pg_user}@127.0.0.1:${test_postgres_port}"
  ADMIN_URL="${url}/postgres?sslmode=disable"
  V1_URL="${url}/${V1_DB}?sslmode=disable"
  TARGET_URL="${url}/${TARGET_DB}?sslmode=disable"
  CUTOVER_PREEXISTING_V1=1
  return 0
}

resolve_v1_ref() {
  if [[ -n "$V1_REF" ]]; then
    return 0
  fi
  if git -C "$ROOT" cat-file -e HEAD:backend/db/migrations/001_platform_extensions_and_schemas.sql 2>/dev/null; then
    V1_REF="HEAD"
    return 0
  fi
  local first_v2
  first_v2="$(git -C "$ROOT" log --reverse --format=%H -- backend/db/migrations/base/001_extensions_and_ledger.sql | head -n 1)"
  if [[ -n "$first_v2" ]]; then
    V1_REF="${first_v2}^"
    return 0
  fi
  echo "unable to auto-detect CUTOVER_V1_REF; pass CUTOVER_V1_REF=<commit>" >&2
  return 1
}

prepare_v1_source() {
  if [[ -z "${CUTOVER_ADMIN_URL:-}" || -z "${CUTOVER_V1_DB:-}" ]]; then
    db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$V1_DB\" WITH (FORCE)" >/dev/null 2>&1 || true
    db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$V1_DB\""
    resolve_v1_ref
    git -C "$ROOT" worktree add --detach --no-checkout "$v1_worktree" "$V1_REF"
    git -C "$v1_worktree" sparse-checkout set --cone backend scripts
    git -C "$v1_worktree" checkout --detach "$V1_REF"
    (cd "$v1_worktree/backend" && isolated DATABASE_URL="$V1_URL" MIGRATIONS_DIR="$v1_worktree/backend/db/migrations" \
      go run ./cmd/migrate)
  else
    CUTOVER_PREEXISTING_V1=1
    # Clone preexisting v1 reference DB into a temporary rehearsal DB before loading fixture rows.
    local src_ref="$V1_DB"
    V1_DB="cutover_v1_work_$$"
    local base="${ADMIN_URL%/*}"
    local query=""
    if [[ "$ADMIN_URL" == *"?"* ]]; then query="?${ADMIN_URL#*\?}"; fi
    V1_URL="${base}/${V1_DB}${query}"
    unset CUTOVER_PREEXISTING_V1
    db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$V1_DB\" TEMPLATE \"$src_ref\""
  fi
  db_psql "$V1_URL" -v ON_ERROR_STOP=1 -v owner_email="$PLATFORM_ADMIN_EMAIL" -f "$HERE/fixtures/v1_fixture.sql"
}

snapshot_v1() {
  isolated pg_dump -Fc --no-owner --no-privileges "$V1_URL" > "$OUT/v1.dump"
  ls -lh "$OUT/v1.dump"
}

restore_into_target() {
  db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$TARGET_DB\" WITH (FORCE)" >/dev/null 2>&1 || true
  db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$TARGET_DB\""
  isolated pg_restore -d "$TARGET_URL" --no-owner --no-privileges --exit-on-error "$OUT/v1.dump"
  db_psql "$TARGET_URL" -At -c "SELECT 'restored v1 versions='||count(*) FROM public.schema_migrations"
}

prepare_v1_schemas() {
  db_psql "$TARGET_URL" -v ON_ERROR_STOP=1 -f "$HERE/prepare_v1_schemas.sql"
}

v2_migrate() {
  local tags=()
  [[ -f "$ROOT/../linear-erp/backend/go.mod" ]] && tags+=(erp_embedded)
  [[ -f "$ROOT/../linear-job/backend/go.mod" ]] && tags+=(jobs_embedded)
  [[ -f "$ROOT/extensions/study-journal/backend/go.mod" ]] && tags+=(ext_study_journal)
  local tag_args=()
  (( ${#tags[@]} > 0 )) && tag_args=(-tags "${tags[*]}")
  (cd "$ROOT/backend" && isolated DATABASE_URL="$TARGET_URL" MIGRATIONS_DIR="$ROOT/backend/db/migrations" \
    MIGRATION_MODULES=all go run ${tag_args[@]+"${tag_args[@]}"} ./cmd/migrate)
}

run_cutover() {
  db_psql "$TARGET_URL" -v ON_ERROR_STOP=1 -f "$HERE/v1_to_v2.sql"
}

run_verify() {
  local report="$OUT/verify-report.txt"
  db_psql "$TARGET_URL" -v ON_ERROR_STOP=1 -At -f "$HERE/verify_v2.sql" | tee "$report"
  if grep -q '^FAIL' "$report"; then
    echo "verify_v2.sql reported failures" >&2
    return 1
  fi
  if ! grep -q '^PASS' "$report"; then
    echo "verify_v2.sql printed no PASS lines" >&2
    return 1
  fi
}

run_schema_audit() {
  local audit_out="$OUT/audit-report.txt"
  db_psql "$TARGET_URL" -q -At -F '|' -v ON_ERROR_STOP=1 -f "$ROOT/scripts/db/db-schema-audit.sql" | tee "$audit_out"
  if [[ -s "$audit_out" ]]; then
    echo "db-schema-audit.sql reported violations" >&2
    return 1
  fi
}

run_shop_modules_check() {
  local shop_db="cutover_shop_chk_$$"
  local base="${ADMIN_URL%/*}"
  local query=""
  if [[ "$ADMIN_URL" == *"?"* ]]; then query="?${ADMIN_URL#*\?}"; fi
  local shop_url="${base}/${shop_db}${query}"
  db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$shop_db\" WITH (FORCE)" >/dev/null 2>&1 || true
  db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$shop_db\""
  local status=0
  (
    local tags=()
    [[ -f "$ROOT/../linear-erp/backend/go.mod" ]] && tags+=(erp_embedded)
    [[ -f "$ROOT/../linear-job/backend/go.mod" ]] && tags+=(jobs_embedded)
    [[ -f "$ROOT/extensions/study-journal/backend/go.mod" ]] && tags+=(ext_study_journal)
    local tag_args=()
    (( ${#tags[@]} > 0 )) && tag_args=(-tags "${tags[*]}")
    cd "$ROOT/backend" && isolated DATABASE_URL="$shop_url" MIGRATIONS_DIR="$ROOT/backend/db/migrations" \
      MIGRATION_MODULES=shop go run ${tag_args[@]+"${tag_args[@]}"} ./cmd/migrate
  ) || status=1
  if (( status == 0 )); then
    local unexpected
    unexpected="$(db_psql "$shop_url" -At -c "
      SELECT string_agg(nspname, ',') FROM pg_namespace
      WHERE nspname IN ('billing', 'learn', 'jobs', 'collab', 'video')
    ")"
    if [[ -n "$unexpected" ]]; then
      echo "shop modules unexpectedly created non-shop schemas: $unexpected" >&2
      status=1
    fi
    local missing
    missing="$(db_psql "$shop_url" -At -c "
      SELECT string_agg(req, ',') FROM unnest(ARRAY['identity', 'platform', 'erp']) AS req
      WHERE NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = req)
    ")"
    if [[ -n "$missing" ]]; then
      echo "shop modules missing required schemas: $missing" >&2
      status=1
    fi
  fi
  db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$shop_db\" WITH (FORCE)" >/dev/null 2>&1 || true
  return "$status"
}

echo "v1 -> v2 schema cutover rehearsal"
run_step postgres-up       postgres_up
run_step v1-source-fixture prepare_v1_source
run_step snapshot-v1       snapshot_v1
run_step restore-target    restore_into_target
run_step prepare-schemas   prepare_v1_schemas
run_step v2-migrate        v2_migrate
run_step cutover           run_cutover
run_step verify-v2         run_verify
run_step schema-audit      run_schema_audit
run_step shop-modules-chk  run_shop_modules_check

echo
echo "Durations"
printf '  %s\n' "${TIMINGS[@]}"
echo
echo "Verification"
sed 's/^/  /' "$OUT/verify-report.txt"
echo
echo "Rehearsal passed."
