#!/usr/bin/env bash
# Rehearse the legacy -> unified database cutover end to end on a disposable
# PostgreSQL 18 (docs/DATABASE.md, "Databases migrated by the retired tree").
#
#   ./scripts/db-cutover/rehearse.sh [--docker] [--keep] [--skip-legacy-build]
#
# 1. starts an isolated native PostgreSQL 18 instance with pgvector when
#    available, or a pgvector/pgvector:pg18 container on loopback;
# 2. checks the retired tree out of git history (CUTOVER_LEGACY_REF, the commit
#    before the 2026-11-30 re-baseline) into a scratch worktree and applies it,
#    its seeds and its ERP development seed to the legacy database, then loads
#    fixtures/legacy_fixture.sql;
# 3. takes a pg_dump of the legacy database and restores it into the target,
#    exactly as the runbook does with a production snapshot;
# 4. prepare_legacy_schemas.sql, the unified migrations, legacy_to_unified.sql,
#    the unified seeds (Pad and ERP), verify.sql, scripts/db/db-schema-audit.sh;
# 5. prints every step's duration and cleans up, unless --keep.
#
# Needs Git, Go and the PostgreSQL client. Use --docker to select the container.
# Use --skip-legacy-build with an existing kept Docker rehearsal.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/scripts/db-cutover"
out_root="${CUTOVER_OUT_DIR:-$ROOT/.local/db-cutover}"
KEEP=0
SKIP_LEGACY_BUILD=0
USE_DOCKER=0
for arg in "$@"; do
  case "$arg" in
    --docker) USE_DOCKER=1 ;;
    --keep) KEEP=1 ;;
    --skip-legacy-build) SKIP_LEGACY_BUILD=1; USE_DOCKER=1 ;;
    -h|--help) sed -n '2,/^set -euo pipefail$/p' "$0" | sed '$d'; exit 0 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

PG_PORT="${CUTOVER_PG_PORT:-55433}"
CONTAINER="${CUTOVER_PG_CONTAINER:-lb-db-cutover}"
PG_IMAGE="${CUTOVER_PG_IMAGE:-pgvector/pgvector:pg18}"
PG_USER=cutover
PG_PASSWORD=cutover
LEGACY_DB="${CUTOVER_LEGACY_DB:-cutover_legacy}"
TARGET_DB="${CUTOVER_TARGET_DB:-cutover_unified}"
if (( SKIP_LEGACY_BUILD )) && [[ -z "${CUTOVER_TARGET_DB:-}" ]]; then
  TARGET_DB="cutover_unified_$(date +%s)_$$"
fi
LEGACY_REF="${CUTOVER_LEGACY_REF:-5830e057e^}"
PLATFORM_ADMIN_EMAIL="${PLATFORM_ADMIN_EMAIL:-owner@linearbits.com}"
PLATFORM_ADMIN_DOMAIN="${PLATFORM_ADMIN_DOMAIN:-linearbits.com}"

for database in "$LEGACY_DB" "$TARGET_DB"; do
  if [[ ! "$database" =~ ^[a-z][a-z0-9_]{0,62}$ ]] ||
    [[ "$database" == postgres || "$database" == template0 || "$database" == template1 ]]; then
    echo "rehearse: expected a disposable database name using lowercase letters, digits and underscores" >&2
    exit 2
  fi
done
if [[ "$LEGACY_DB" == "$TARGET_DB" ]]; then
  echo "rehearse: legacy and target database names must differ" >&2
  exit 2
fi

for tool in git go openssl; do
  command -v "$tool" >/dev/null 2>&1 || { echo "rehearse: $tool is required" >&2; exit 1; }
done

source "$ROOT/scripts/db/test-postgres.sh"
if (( USE_DOCKER == 0 )); then
  test_postgres_select
  if [[ -z "$test_postgres_bin" ]]; then
    USE_DOCKER=1
  elif [[ ! -x "$test_postgres_bin/pg_config" || ! -x "$test_postgres_bin/pg_dump" || ! -x "$test_postgres_bin/pg_restore" ]] ||
    [[ ! -f "$("$test_postgres_bin/pg_config" --sharedir)/extension/vector.control" ]]; then
    echo "rehearse: native PostgreSQL 18 needs pgvector and the PostgreSQL 18 dump/restore tools" >&2
    USE_DOCKER=1
  fi
fi
if (( USE_DOCKER )); then
  if [[ ! "$CONTAINER" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]]; then
    echo "rehearse: CUTOVER_PG_CONTAINER must be a container name" >&2
    exit 2
  fi
  if ! command -v docker >/dev/null || ! docker info >/dev/null 2>&1; then
    echo "rehearse: install native PostgreSQL 18 with pgvector or start Docker" >&2
    exit 1
  fi
  docker_endpoint="$(docker context inspect --format '{{.Endpoints.docker.Host}}')"
  if [[ "$docker_endpoint" != unix://* && "$docker_endpoint" != npipe://* ]] ||
    [[ -n "${DOCKER_HOST:-}" && "$DOCKER_HOST" != unix://* && "$DOCKER_HOST" != npipe://* ]]; then
    echo "rehearse: use a local Docker daemon" >&2
    exit 1
  fi
  if [[ ! "$PG_PORT" =~ ^[1-9][0-9]{0,4}$ ]] || (( PG_PORT > 65535 )); then
    echo "rehearse: CUTOVER_PG_PORT must be a valid TCP port" >&2
    exit 2
  fi
else
  command -v node >/dev/null 2>&1 || { echo "rehearse: Node is required to allocate a loopback port" >&2; exit 1; }
  PG_PASSWORD="$(openssl rand -hex 24)"
fi
for tool in psql pg_isready; do
  command -v "$tool" >/dev/null 2>&1 || { echo "rehearse: $tool is required" >&2; exit 1; }
done

umask 077
mkdir -p "$out_root"
OUT="$(mktemp -d "$(cd "$out_root" && pwd -P)/run.$(date -u +%Y%m%dT%H%M%SZ).XXXXXX")"
printf '{}\n' > "$OUT/empty-secrets.yaml"
PGPASSFILE="$OUT/pgpass"
legacy_worktree="$OUT/legacy-src"
created_container=''
created_docker_target=0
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
  # run_step <name> <command...>: runs the command with its output in a log,
  # records its duration, and stops the rehearsal on failure.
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
    tail -40 "$log" >&2
    exit 1
  fi
}

cleanup() {
  local status=$?
  trap - EXIT
  if (( KEEP )); then
    echo "kept: databases $LEGACY_DB and $TARGET_DB (port $PG_PORT), rehearsal state $OUT"
    exit "$status"
  fi
  if [[ -e "$legacy_worktree/.git" ]]; then
    git -C "$ROOT" worktree remove --force "$legacy_worktree" || status=1
  fi
  if [[ -n "$created_container" ]]; then
    docker rm -f "$created_container" >/dev/null || status=1
  elif (( created_docker_target )); then
    db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "drop database \"$TARGET_DB\" with (force)" >/dev/null || status=1
  elif test_postgres_stop_native; then
    if [[ "$test_postgres_data" == "$OUT/postgres-data" ]]; then
      rm -rf -- "$test_postgres_data"
    fi
  else
    status=1
  fi
  if [[ -f "$PGPASSFILE" ]]; then
    unlink "$PGPASSFILE"
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# ---------------------------------------------------------------------------
postgres_up() {
  if (( USE_DOCKER == 0 )); then
    test_postgres_start_native "$OUT" "$PG_USER" "$PG_PASSWORD" "$LEGACY_DB" || return 1
    PG_PORT="$test_postgres_port"
  elif (( SKIP_LEGACY_BUILD )); then
    if [[ "$(docker port "$CONTAINER" 5432/tcp)" != "127.0.0.1:$PG_PORT" ]]; then
      echo "expected kept container $CONTAINER on 127.0.0.1:$PG_PORT" >&2
      return 1
    fi
  else
    if docker container inspect "$CONTAINER" >/dev/null 2>&1; then
      echo "container $CONTAINER already exists; use a different CUTOVER_PG_CONTAINER or resume the kept rehearsal" >&2
      return 1
    fi
    created_container="$(docker create --name "$CONTAINER" -e POSTGRES_PASSWORD="$PG_PASSWORD" \
      -e POSTGRES_USER="$PG_USER" -e POSTGRES_DB="$LEGACY_DB" -p "127.0.0.1:$PG_PORT:5432" "$PG_IMAGE")" || return 1
    docker start "$created_container" >/dev/null || return 1
  fi

  printf '127.0.0.1:%s:*:%s:%s\n' "$PG_PORT" "$PG_USER" "$PG_PASSWORD" > "$PGPASSFILE" || return 1
  local url="postgres://$PG_USER@127.0.0.1:$PG_PORT"
  ADMIN_URL="$url/postgres?sslmode=disable"
  LEGACY_URL="$url/$LEGACY_DB?sslmode=disable"
  TARGET_URL="$url/$TARGET_DB?sslmode=disable"
  for _ in $(seq 1 60); do
    if isolated pg_isready -d "$ADMIN_URL" >/dev/null 2>&1; then
      db_psql "$ADMIN_URL" -Atqc "select current_setting('server_version_num')::int between 180000 and 189999" | grep -qx t
      return
    fi
    sleep 1
  done
  echo "postgres did not become ready on 127.0.0.1:$PG_PORT" >&2
  return 1
}

create_target() {
  if (( SKIP_LEGACY_BUILD )) &&
    [[ "$(db_psql "$ADMIN_URL" -Atqc "select 1 from pg_database where datname = '$TARGET_DB'")" == 1 ]]; then
    echo "target database $TARGET_DB already exists; set an unused CUTOVER_TARGET_DB" >&2
    return 1
  fi
  db_psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "create database \"$TARGET_DB\"" || return 1
  if (( SKIP_LEGACY_BUILD )); then
    created_docker_target=1
  fi
}

legacy_checkout() {
  git -C "$ROOT" worktree add --detach --no-checkout "$legacy_worktree" "$LEGACY_REF" || return 1
  git -C "$legacy_worktree" sparse-checkout set --cone backend db scripts || return 1
  git -C "$legacy_worktree" checkout --detach "$LEGACY_REF"
}

legacy_migrate_and_seed() {
  (cd "$legacy_worktree" && isolated DATABASE_URL="$LEGACY_URL" SEED_CONTENT=1 ./scripts/migrate-db.sh)
}

legacy_erp_seed() {
  (cd "$legacy_worktree/backend" && isolated DATABASE_URL="$LEGACY_URL" SEED_PROFILE=development SEED_SKIP_BACKUP=1 \
    SEED_DATA_DIR="$PWD/erp/db/seed/data" SEED_DEV_USER_PASSWORD='Rehearsal-seed-password-1' \
    APP_ENCRYPTION_KEY="$(openssl rand -hex 32)" JWT_SECRET="$(openssl rand -hex 32)" \
    go run ./erp/cmd/seed)
}

legacy_fixture() {
  db_psql "$LEGACY_URL" -v ON_ERROR_STOP=1 -v owner_email="$PLATFORM_ADMIN_EMAIL" -f "$HERE/fixtures/legacy_fixture.sql" || return 1
  db_psql "$LEGACY_URL" -At -c "select 'legacy profiles='||count(*) from public.profiles"
}

snapshot_legacy() {
  if (( USE_DOCKER )); then
    docker exec "$CONTAINER" pg_dump -U "$PG_USER" -Fc --no-owner --no-privileges "$LEGACY_DB"
  else
    isolated "$test_postgres_bin/pg_dump" -Fc --no-owner --no-privileges "$LEGACY_URL"
  fi >"$OUT/legacy.dump" || return 1
  ls -l "$OUT/legacy.dump"
}

restore_into_target() {
  if (( USE_DOCKER )); then
    docker exec -i "$CONTAINER" pg_restore -U "$PG_USER" -d "$TARGET_DB" --no-owner --no-privileges --exit-on-error <"$OUT/legacy.dump"
  else
    isolated "$test_postgres_bin/pg_restore" -d "$TARGET_URL" --no-owner --no-privileges --exit-on-error "$OUT/legacy.dump"
  fi || return 1
  db_psql "$TARGET_URL" -At -c "select 'restored legacy versions='||count(*) from public.schema_migrations"
}

prepare_schemas() {
  db_psql "$TARGET_URL" -v ON_ERROR_STOP=1 -f "$HERE/prepare_legacy_schemas.sql"
}

unified_migrate() {
  local tags=(erp_embedded)
  [[ -f "$ROOT/../linear-job/backend/go.mod" ]] && tags+=(jobs_embedded)
  [[ -f "$ROOT/extensions/study-journal/backend/go.mod" ]] && tags+=(ext_study_journal)
  (cd "$ROOT/backend" && isolated DATABASE_URL="$TARGET_URL" MIGRATIONS_DIR="$ROOT/backend/db/migrations" go run -tags "${tags[*]}" ./cmd/migrate)
}

cutover() {
  db_psql "$TARGET_URL" -v ON_ERROR_STOP=1 -f "$HERE/legacy_to_unified.sql"
}

unified_seeds() {
  (cd "$ROOT" && isolated DATABASE_URL="$TARGET_URL" SEED_CONTENT=1 ./scripts/migrate-db.sh) || return 1
  (cd "$ROOT/backend" && isolated DATABASE_URL="$TARGET_URL" SEED_PROFILE=development SEED_SKIP_BACKUP=1 \
    SEED_DATA_DIR="$ROOT/../linear-erp/backend/db/seed/data" SEED_DEV_USER_PASSWORD='Rehearsal-seed-password-1' \
    APP_ENCRYPTION_KEY="$(openssl rand -hex 32)" JWT_SECRET="$(openssl rand -hex 32)" \
    go run github.com/LinearBits/linear-erp/cmd/seed)
}

verify() {
  local report="$OUT/verify-report.txt"
  db_psql "$TARGET_URL" -v ON_ERROR_STOP=1 -At -f "$HERE/verify.sql" | tee "$report" || return 1
  if grep -q '^FAIL' "$report"; then
    echo "verify.sql reported failures" >&2
    return 1
  fi
  if ! grep -q '^PASS' "$report"; then
    echo "verify.sql printed no PASS line" >&2
    return 1
  fi
}

schema_audit() {
  isolated DATABASE_URL="$TARGET_URL" "$ROOT/scripts/db/db-schema-audit.sh"
}

# ---------------------------------------------------------------------------
echo "Legacy -> unified cutover rehearsal"
if (( USE_DOCKER )); then echo "  PostgreSQL: Docker"; else echo "  PostgreSQL: native PostgreSQL 18"; fi
echo "  legacy tree: $LEGACY_REF   legacy db: $LEGACY_DB   target db: $TARGET_DB   logs: $OUT"
run_step postgres-up           postgres_up
run_step create-target         create_target
if (( SKIP_LEGACY_BUILD == 0 )); then
  run_step legacy-checkout     legacy_checkout
  run_step legacy-migrate-seed legacy_migrate_and_seed
  run_step legacy-erp-seed     legacy_erp_seed
  run_step legacy-fixture      legacy_fixture
fi
run_step snapshot-legacy       snapshot_legacy
run_step restore-into-target   restore_into_target
run_step prepare-schemas       prepare_schemas
run_step unified-migrate       unified_migrate
run_step cutover               cutover
run_step unified-seeds         unified_seeds
run_step verify                verify
run_step schema-audit          schema_audit

echo
echo "Durations"
printf '  %s\n' "${TIMINGS[@]}"
echo
echo "Copy summary (legacy_cutover.log)"
db_psql "$TARGET_URL" -At -F' ' -c "select phase, count(*), coalesce(sum(legacy_rows),0), coalesce(sum(rows_written),0) from legacy_cutover.log group by phase order by min(seq)" | awk '{printf "  %-10s tables=%-4s legacy_rows=%-8s rows_written=%s\n", $1, $2, $3, $4}'
echo
echo "Verification"
sed 's/^/  /' "$OUT/verify-report.txt"
echo
echo "Database sizes"
db_psql "$ADMIN_URL" -At -c "select '  '||datname||' '||pg_size_pretty(pg_database_size(datname)) from pg_database where datname in ('$LEGACY_DB','$TARGET_DB') order by 1"
echo
echo "Rehearsal passed."
