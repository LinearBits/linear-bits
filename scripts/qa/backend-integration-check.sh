#!/usr/bin/env bash
# Run the backend integration lane (make backend-check-integration: database,
# tagged Yjs, route, and race checks) against its own disposable PostgreSQL 18.
#
# The database always runs on loopback, from native PostgreSQL 18 when it is
# installed and from Docker otherwise. An ambient DATABASE_URL or
# TEST_DATABASE_URL is ignored, so this script cannot reach a shared or
# production database. See docs/TESTING.md for the optional tenant fixtures.
#
# Usage:
#   make backend-integration-check
#   ./scripts/qa/backend-integration-check.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
source "$ROOT/scripts/db/test-postgres.sh"
erp_backend="$ROOT/../linear-erp/backend"
jobs_backend="$ROOT/../linear-job/backend"

for tool in go node openssl psql; do
  if ! command -v "$tool" >/dev/null; then
    echo "$tool is required." >&2
    exit 1
  fi
done
test_postgres_select

# migrate-db.sh builds cmd/migrate with -tags erp_embedded, which links ERP's
# Zen rules engine: prepare core's and ERP's native libraries before it runs.
echo "==> native libraries"
make backend-native

umask 077
state="$(mktemp -d "${TMPDIR:-/tmp}/backend-integration-check.XXXXXX")"
container_id=''
fixture_socket=''
cleanup() {
  local rc=0
  test_postgres_stop_native || rc=1
  if [[ -n "$fixture_socket" ]]; then rmdir "$fixture_socket" || rc=1; fi
  if [[ -n "$container_id" ]]; then docker rm -f "$container_id" >/dev/null || rc=1; fi
  rm -rf -- "$state"
  return "$rc"
}
trap cleanup EXIT

echo "==> disposable Postgres 18"
database=linear_learn_audit_test
password="$(openssl rand -hex 24)"
if [[ -n "$test_postgres_bin" ]]; then
  if [[ -f "$jobs_backend/go.mod" && -f "$erp_backend/go.mod" ]]; then
    fixture_socket="$(mktemp -d /tmp/linear-jobs.XXXXXXXX)"
  fi
  test_postgres_start_native "$state" pad_test "$password" "$database" "$fixture_socket"
  port="$test_postgres_port"
else
  printf 'POSTGRES_USER=pad_test\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=%s\n' "$password" "$database" >"$state/postgres.env"
  container_id="$(docker run -d --name "linear-backend-integration-$$" --env-file "$state/postgres.env" \
    -p 127.0.0.1::5432 postgres:18)"
  port="$(docker port "$container_id" 5432/tcp | awk -F: 'NR==1 { print $NF }')"
  if [[ -z "$port" ]]; then
    echo "Disposable Postgres did not publish a loopback port." >&2
    exit 1
  fi
  ready=0
  for _ in {1..60}; do
    if docker exec "$container_id" pg_isready -U pad_test -d "$database" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 1
  done
  if [[ "$ready" -ne 1 ]]; then
    echo "Disposable Postgres 18 did not become ready." >&2
    exit 1
  fi
fi

export TEST_DATABASE_URL="postgres://pad_test:$password@127.0.0.1:$port/$database?sslmode=disable"
unset OWNER_DATABASE_URL DATABASE_CONNECTION DATABASE_PUBLIC_URL DATABASE_URL_PRODUCTION
unset TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL
export ENGAGEMENT_TEST_DATABASE_URL="$TEST_DATABASE_URL" NATIVE_AUTH_TEST_DATABASE_URL="$TEST_DATABASE_URL"
if [[ -n "$fixture_socket" ]]; then
  for fixture in legacy_jobs_privacy_fixture primary_jobs_privacy_fixture; do
    PGPASSWORD="$password" PGSSLMODE=disable "$test_postgres_bin/createdb" -w -h 127.0.0.1 -p "$port" -U pad_test "$fixture"
  done
  socket_query="host=$fixture_socket&port=$port&sslmode=disable"
  export TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL="postgres://pad_test@/legacy_jobs_privacy_fixture?$socket_query"
  export TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL="postgres://pad_test@/primary_jobs_privacy_fixture?$socket_query"
fi
export PLATFORM_ADMIN_EMAIL=admin@linearbits.com
SECRETS_ENCRYPTION_KEY="$(openssl rand -base64 32 | tr -d '\n')"
CREDENTIAL_SIGNING_KEY="$(openssl rand -base64 32 | tr -d '\n')"
APP_ENCRYPTION_KEY="$(openssl rand -hex 32)"
JWT_SECRET="$(openssl rand -hex 32)"
export SECRETS_ENCRYPTION_KEY CREDENTIAL_SIGNING_KEY APP_ENCRYPTION_KEY JWT_SECRET
unset DATABASE_URL APP_ENV

echo "==> migrations and seeds"
DATABASE_URL="$TEST_DATABASE_URL" ./scripts/migrate-db.sh

if [[ -n "${INTEGRATION_ERP_SEED_DIR:-}" ]]; then
  node scripts/db/assert-disposable-test-database.mjs
  if [[ ! -d "$INTEGRATION_ERP_SEED_DIR/tenants" || ! -d "$INTEGRATION_ERP_SEED_DIR/development" ]]; then
    echo 'INTEGRATION_ERP_SEED_DIR must contain the tenants and development directories.' >&2
    exit 1
  fi
  echo "==> seeding local ERP development fixtures"
  env -i PATH="$PATH" HOME="$HOME" GOWORK=off APP_ENV=development \
    DATABASE_URL="$TEST_DATABASE_URL" OWNER_DATABASE_URL="$TEST_DATABASE_URL" \
    APP_ENCRYPTION_KEY="$APP_ENCRYPTION_KEY" JWT_SECRET="$JWT_SECRET" \
    SEED_DEV_USER_PASSWORD="$(openssl rand -hex 24)" SEED_PROFILE=development \
    SEED_DATA_DIR="$erp_backend/db/seed/data" \
    SEED_PRIVATE_DATA_DIR="$(cd "$INTEGRATION_ERP_SEED_DIR" && pwd)" \
    go -C "$erp_backend" run ./cmd/seed --no-backup >"$state/seed.log" 2>&1 || {
      echo 'Failed to seed the disposable ERP tenant. Check the development fixture bundle.' >&2
      exit 1
    }
fi

echo "==> integration lane"
# The ML smoke test owns the gateway and its embedding fixtures.
excluded='TestLivePadSkillExtraction|TestLiveSimilarItems'
if [[ ! -f packages/anim-animations/src/curated.generated.ts ]]; then
  excluded+='|TestInsertIndexAcceptsTheCheckedInCuratedBarrel'
fi
if [[ -z "$fixture_socket" ]]; then
  excluded+='|TestLegacyJobsPrivacyAcrossDatabases'
fi
make backend-check-integration BACKEND_INTEGRATION_SKIP="^($excluded)" \
  ${BACKEND_INTEGRATION_FAILFAST:+BACKEND_INTEGRATION_FAILFAST="$BACKEND_INTEGRATION_FAILFAST"}
