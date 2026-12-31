#!/usr/bin/env bash
# Run the backend integration lane (make backend-check-integration: database,
# tagged Yjs, route, and race checks) against its own disposable PostgreSQL 18.
#
# Selects only Go packages that carry `//go:build.*integration` tests (so pure
# unit packages and archtest are not recompiled and rerun under -race -p=1).
# Pass --shard=I/N to split those packages across N weighted parallel runners.
#
# Usage:
#   make backend-integration-check
#   ./scripts/qa/backend-integration-check.sh [--shard=1/4] [--list-shards=4]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

SHARD=""
LIST_SHARDS=""
for arg in "$@"; do
  case "$arg" in
    --shard=*) SHARD="${arg#--shard=}" ;;
    --list-shards=*) LIST_SHARDS="${arg#--list-shards=}" ;;
    *)
      echo "Unknown argument: $arg" >&2
      echo "Usage: $0 [--shard=I/N] [--list-shards=N]" >&2
      exit 2
      ;;
  esac
done

select_integration_pkgs() {
  local shard_spec="${1:-1/1}"
  python3 - "$ROOT/backend" "$shard_spec" <<'PY'
import pathlib, re, sys

backend = pathlib.Path(sys.argv[1])
idx_s, total_s = sys.argv[2].split("/", 1)
shard_idx, shard_total = int(idx_s), int(total_s)
if shard_idx < 1 or shard_total < 1 or shard_idx > shard_total:
    sys.exit(f"Invalid shard spec: {sys.argv[2]}")

# Weights measured from CI run 52881104207 (seconds on ubuntu-latest with -race -p=1).
MEASURED_WEIGHTS = {
    "./internal/domains/identity/auth": 285,
    "./internal/domains/learning/learning": 225,
    "./internal/app": 180,
    "./internal/domains/learning/content": 60,
}
BUILD_RE = re.compile(r"^//go:build\b.*\bintegration\b", re.MULTILINE)

counts: dict[str, int] = {}
for path in backend.rglob("*.go"):
    try:
        text = path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        continue
    if BUILD_RE.search(text):
        rel = "./" + path.parent.relative_to(backend).as_posix()
        counts[rel] = counts.get(rel, 0) + 1

weighted = sorted(
    ((MEASURED_WEIGHTS.get(pkg, count * 5), pkg) for pkg, count in counts.items()),
    key=lambda item: (-item[0], item[1]),
)
bins: list[list[str]] = [[] for _ in range(shard_total)]
loads = [0] * shard_total
for weight, pkg in weighted:
    target = min(range(shard_total), key=lambda i: (loads[i], i))
    bins[target].append(pkg)
    loads[target] += weight

print(",".join(sorted(bins[shard_idx - 1])))
PY
}

if [[ -n "$LIST_SHARDS" ]]; then
  for i in $(seq 1 "$LIST_SHARDS"); do
    echo "shard $i/$LIST_SHARDS: $(select_integration_pkgs "$i/$LIST_SHARDS")"
  done
  exit 0
fi

source "$ROOT/scripts/db/test-postgres.sh"
erp_backend="$ROOT/../linear-erp/backend"
jobs_backend="$ROOT/../linear-job/backend"

for tool in go node openssl psql python3; do
  if ! command -v "$tool" >/dev/null; then
    echo "$tool is required." >&2
    exit 1
  fi
done
test_postgres_select

INTEGRATION_PKGS="$(select_integration_pkgs "${SHARD:-1/1}")"
if [[ -z "$INTEGRATION_PKGS" ]]; then
  echo "No integration packages selected for shard ${SHARD:-1/1}."
  exit 0
fi
echo "==> selected integration packages (${SHARD:-1/1}): $INTEGRATION_PKGS"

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
  test_postgres_jobs_fixtures "$fixture_socket" pad_test "$password"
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
make backend-check-integration \
  BACKEND_INTEGRATION_PKGS="$INTEGRATION_PKGS" \
  BACKEND_INTEGRATION_SKIP="^($excluded)" \
  ${BACKEND_INTEGRATION_FAILFAST:+BACKEND_INTEGRATION_FAILFAST="$BACKEND_INTEGRATION_FAILFAST"}
