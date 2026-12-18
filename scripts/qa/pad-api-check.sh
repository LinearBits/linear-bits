#!/usr/bin/env bash
# Format, vet, build, and test the Pad API, including migrations and seeds.
#
# The database step always starts its own PostgreSQL 18 server on loopback and
# points TEST_DATABASE_URL and DATABASE_URL only at that database. An ambient
# URL is ignored so this script cannot reach a shared or production database.
#
# Usage:
#   make pad-api-check
#   ./scripts/qa/pad-api-check.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
source "$ROOT/scripts/db/test-postgres.sh"

if ! command -v gofmt >/dev/null || ! command -v go >/dev/null; then
  echo "Go is required." >&2
  exit 1
fi
if ! command -v node >/dev/null; then
  echo "Node is required to verify the disposable database." >&2
  exit 1
fi
if ! command -v openssl >/dev/null; then
  echo "OpenSSL is required to generate the database password." >&2
  exit 1
fi
test_postgres_select
# The tags the production server is built with (Dockerfile), falling back to
# no_erp / no_jobs when a sibling checkout is absent or stripped.
erp_tag="no_erp"
if [[ -f "$ROOT/../linear-erp/backend/go.mod" ]] && grep -q 'github\.com/LinearBits/linear-erp' "$ROOT/backend/go.mod"; then
  erp_tag="erp_embedded"
fi
jobs_tag="no_jobs"
if [[ -f "$ROOT/../linear-job/backend/go.mod" ]] && grep -q 'github\.com/LinearBits/linear-job' "$ROOT/backend/go.mod"; then
  jobs_tag="jobs_embedded"
fi
go_tags="$erp_tag ext_study_journal $jobs_tag"
python3 "$ROOT/backend/scripts/prepare-zen-native.py"

unformatted="$(gofmt -l backend)"
if [[ -n "$unformatted" ]]; then
  echo "Go code is not formatted:" >&2
  echo "$unformatted" >&2
  exit 1
fi

vet_module() {
  local module_dir="$1"
  echo "==> go vet $module_dir"
  (cd "$module_dir" && GOWORK=off go vet -tags "$go_tags" ./...)
}

vet_module backend/shared
vet_module backend/realtime
vet_module backend

echo "==> go build backend"
(cd backend && GOWORK=off go build -tags "$go_tags" ./...)

test_module() {
  local module_dir="$1"
  echo "==> go test $module_dir"
  (cd "$module_dir" && GOWORK=off go test -tags "$go_tags" -race -count=1 ./...)
}

test_module backend/shared
test_module backend/realtime

umask 077
state="$(mktemp -d "${TMPDIR:-/tmp}/pad-api-check.XXXXXX")"
container_id=''
cleanup() {
  local rc=0
  test_postgres_stop_native || rc=1
  if [[ -n "$container_id" ]]; then docker rm -f "$container_id" >/dev/null || rc=1; fi
  rm -rf -- "$state"
  return "$rc"
}
trap cleanup EXIT

echo "==> disposable Postgres 18"
database=linear_learn_audit_test
password="$(openssl rand -hex 24)"
if [[ -n "$test_postgres_bin" ]]; then
  test_postgres_start_native "$state" pad_test "$password" "$database"
  port="$test_postgres_port"
else
  printf 'POSTGRES_USER=pad_test\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=%s\n' "$password" "$database" >"$state/postgres.env"
  container_id="$(docker run -d --name "linear-pad-api-check-$$" --env-file "$state/postgres.env" \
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
export DATABASE_URL="$TEST_DATABASE_URL"
node scripts/db/assert-disposable-test-database.mjs
export PLATFORM_ADMIN_EMAIL=admin@linearbits.com

echo "==> migration, seed, and API tests"
log="$state/go-tests.log"
set +e
(
  cd backend && GOWORK=off go test -tags "$go_tags" -race -p 1 -count=1 ./...
) 2>&1 | tee "$log"
status="${PIPESTATUS[0]}"
set -e
if grep -q "TEST_DATABASE_URL not set" "$log"; then
  echo "Migration or seed tests skipped because no database was set." >&2
  exit 1
fi
exit "$status"
