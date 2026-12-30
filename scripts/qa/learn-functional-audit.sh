#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
source "$ROOT/scripts/db/test-postgres.sh"
LEARN_DIR="$ROOT/web"
BACKEND_DIR="$ROOT/backend"
REGRESSION_DIR="$BACKEND_DIR/regression"
ANIM_PACKAGE="$ROOT/packages/anim-animations"
ML_DIR="$ROOT/ml"
EXPECTED_NODE=v24.19.0
AUDIT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/web-audit.XXXXXX")"
AUDIT_VITE_ENV_DIR="$AUDIT_DIR/vite-env"
AUDIT_ENV_FILE="$AUDIT_VITE_ENV_DIR/.env.audit.local"
AUDIT_NONCE="${AUDIT_DIR##*.}"
PG_CONTAINER_NAME="linear-learn-audit-pg-$AUDIT_NONCE"
PG_CONTAINER_ID=''
PG_FIXTURE_SOCKET=''
PG_PASSWORD="$(openssl rand -hex 24)"
ADMIN_PASSWORD="$(openssl rand -base64 24 | tr -d '\n')"
ADMIN_EMAIL=admin@linearbits.com
TEST_PASSWORD="$(openssl rand -base64 24 | tr -d '\n')"
HOCUS_SECRET="$(openssl rand -hex 32)"
ERP_JWT_SECRET="$(openssl rand -hex 32)"
ERP_ENCRYPTION_KEY="$(openssl rand -hex 32)"
ENCRYPTION_KEY="$(openssl rand -base64 32 | tr -d '\n')"
CREDENTIAL_KEY="$(openssl rand -base64 32 | tr -d '\n')"
RUNNER_SECRET="$(openssl rand -hex 32)"
SECRET_SENTINELS_FILE="$AUDIT_DIR/protected-secret-sentinels.txt"
SECRET_EXCLUDE_FILE="$AUDIT_DIR/protected-secret-exclusions.txt"
RUNNER_STATE_FILE="$ROOT/.local/piston-linode/state.env"
LOCAL_CATALOG_URL=''
BROWSER_LOCAL_ONLY=0
PG_ENV_FILE="$AUDIT_DIR/postgres.env"
PADML_VENV="$AUDIT_DIR/padml-venv"
PADML_RUN_DIR="$AUDIT_DIR/padml-run"
BACKEND_ENV_FILE="$AUDIT_DIR/backend.env"
PGPASS_FILE="$AUDIT_DIR/pgpass"
CHILD_PIDS=()
CHILD_GROUPS=()
FOREGROUND_PID=''
FOREGROUND_GROUP=''
FOREGROUND_GROUP_FILE="$AUDIT_DIR/foreground-process-group"
OWNED_FIXED_PORTS=()
AUDIT_FAST="${LEARN_AUDIT_FAST:-0}"
AUDIT_FAST_WORKFLOW="${LEARN_AUDIT_FAST_WORKFLOW:-0}"
AUDIT_FAST_AUTH_ROUTES="${LEARN_AUDIT_FAST_AUTH_ROUTES:-0}"
AUDIT_FAST_AUTH_ROLE="${LEARN_AUDIT_FAST_AUTH_ROLE:-}"
AUDIT_FAST_ROUTE_IDS="${LEARN_AUDIT_FAST_ROUTE_IDS:-}"
SKIP_BACKEND_INTEGRATION="${LEARN_AUDIT_SKIP_BACKEND_INTEGRATION:-0}"
AUDIT_HOLD="${LEARN_AUDIT_HOLD:-0}"
AUDIT_ASSETS="${LEARN_AUDIT_ASSETS:-1}"
AUDIT_DEV="${LEARN_AUDIT_DEV:-0}"
AUDIT_LOCAL_RUNNER="${LEARN_AUDIT_LOCAL_RUNNER:-0}"
ALLOW_DIRTY="${LEARN_AUDIT_ALLOW_DIRTY:-0}"
SKIP_RUNNER_ATTESTATION="${LEARN_AUDIT_SKIP_RUNNER_ATTESTATION:-0}"
SKIP_ORPHANS="${LEARN_AUDIT_SKIP_ORPHANS:-0}"
AUDIT_APP_PORT="${LEARN_AUDIT_APP_PORT:-4321}"
AUDIT_API_PORT="${LEARN_AUDIT_API_PORT:-8070}"
AUDIT_HOCUSPOCUS_PORT="${LEARN_AUDIT_HOCUSPOCUS_PORT:-1234}"
AUDIT_PADML_PORT="${LEARN_AUDIT_PADML_PORT:-8092}"
AUDIT_CATALOG_PORT="${LEARN_AUDIT_CATALOG_PORT:-4390}"
AUDIT_REGRESSION_PORT="${LEARN_AUDIT_REGRESSION_PORT:-18070}"
AUDIT_REGRESSION_SMTP_PORT="${LEARN_AUDIT_REGRESSION_SMTP_PORT:-18073}"
AUDIT_APP_ORIGIN="http://127.0.0.1:$AUDIT_APP_PORT"
AUDIT_API_ORIGIN="http://127.0.0.1:$AUDIT_API_PORT"
AUDIT_HOCUSPOCUS_URL="ws://127.0.0.1:$AUDIT_HOCUSPOCUS_PORT"
AUDIT_PADML_ORIGIN="http://127.0.0.1:$AUDIT_PADML_PORT"
AUDIT_CATALOG_ORIGIN="http://127.0.0.1:$AUDIT_CATALOG_PORT"
NON_CERTIFYING=0
RESOURCES_STOPPED=0
AUDIT_DIR_REMOVED=0
SECRET_SCAN_READY=0
SECRET_SCAN_COMPLETE=0
CLEANUP_ACTIVE=0
CLEANUP_SIGNAL_STATUS=0
CLEANUP_INTERRUPT_ACTIVE=0
CLEANUP_INTERRUPT_FAILED=0

die() {
  printf '%s\n' "$*" >&2
  exit 1
}

validate_audit_port() {
  local label="$1"
  local value="$2"
  if [[ ! "$value" =~ ^[1-9][0-9]{0,4}$ ]] || (( 10#$value < 1024 || 10#$value > 65535 )); then
    die "$label must be a canonical decimal port from 1024 through 65535"
  fi
}

validate_audit_ports() {
  local entries=(
    "Learn frontend:$AUDIT_APP_PORT"
    "Pad API:$AUDIT_API_PORT"
    "Hocuspocus:$AUDIT_HOCUSPOCUS_PORT"
    "PadML:$AUDIT_PADML_PORT"
  )
  local entry
  local label
  local port
  local seen=' '
  if [[ "$AUDIT_ASSETS" == "1" ]]; then
    entries+=("Catalog fixture:$AUDIT_CATALOG_PORT")
  fi
  if [[ "$AUDIT_FAST" != "1" ]]; then
    entries+=("Bruno API:$AUDIT_REGRESSION_PORT" "Bruno SMTP:$AUDIT_REGRESSION_SMTP_PORT")
  fi
  for entry in "${entries[@]}"; do
    label="${entry%%:*}"
    port="${entry##*:}"
    validate_audit_port "$label" "$port"
    case "$seen" in
      *" $port "*) die "Audit service ports must be distinct; duplicate active port $port" ;;
    esac
    seen="${seen}${port} "
  done
}

report_unhandled_error() {
  local status=$?
  printf 'Learn functional audit stopped at line %s (exit %s).\n' "$1" "$status" >&2
  return "$status"
}
trap 'report_unhandled_error "$LINENO"' ERR

terminate_process_group() {
  local signal="$1"
  local group="$2"
  kill -"$signal" -- "-$group" 2>/dev/null || true
}

stop_owned_foreground() {
  local foreground_group="$FOREGROUND_GROUP"
  if [[ -z "$foreground_group" && -s "$FOREGROUND_GROUP_FILE" ]]; then
    read -r foreground_group <"$FOREGROUND_GROUP_FILE" || true
  fi
  if [[ -z "$foreground_group" ]]; then return 0; fi
  if kill -0 -- "-$foreground_group" 2>/dev/null; then
    terminate_process_group TERM "$foreground_group"
    for _ in {1..20}; do
      if ! kill -0 -- "-$foreground_group" 2>/dev/null; then break; fi
      sleep 0.25
    done
  fi
  if kill -0 -- "-$foreground_group" 2>/dev/null; then
    terminate_process_group KILL "$foreground_group"
    for _ in {1..20}; do
      if ! kill -0 -- "-$foreground_group" 2>/dev/null; then break; fi
      sleep 0.25
    done
  fi
  if [[ -n "$FOREGROUND_PID" ]]; then wait "$FOREGROUND_PID" 2>/dev/null || true; fi
  if kill -0 -- "-$foreground_group" 2>/dev/null; then
    printf 'Owned foreground process group %s is still running after cleanup.\n' "$foreground_group" >&2
    return 1
  fi
  FOREGROUND_PID=''
  FOREGROUND_GROUP=''
  : >"$FOREGROUND_GROUP_FILE"
}

stop_owned_resources() {
  local failed=0
  local group
  local pid
  local port
  if ! stop_owned_foreground; then failed=1; fi
  if [[ "$RESOURCES_STOPPED" == "1" ]]; then
    if [[ "$failed" != "0" ]]; then return 1; fi
    return 0
  fi
  for group in "${CHILD_GROUPS[@]:-}"; do
    if [[ -n "$group" ]] && kill -0 -- "-$group" 2>/dev/null; then
      terminate_process_group TERM "$group"
    fi
  done
  for _ in {1..20}; do
    local running=0
    for group in "${CHILD_GROUPS[@]:-}"; do
      if [[ -n "$group" ]] && kill -0 -- "-$group" 2>/dev/null; then running=1; fi
    done
    if [[ "$running" == "0" ]]; then break; fi
    sleep 0.25
  done
  for group in "${CHILD_GROUPS[@]:-}"; do
    if [[ -n "$group" ]] && kill -0 -- "-$group" 2>/dev/null; then
      terminate_process_group KILL "$group"
    fi
  done
  for pid in "${CHILD_PIDS[@]:-}"; do
    if [[ -n "$pid" ]]; then wait "$pid" 2>/dev/null || true; fi
  done

  if ! test_postgres_stop_native; then
    printf 'Disposable native PostgreSQL could not be stopped.\n' >&2
    failed=1
  fi
  if [[ -n "$PG_FIXTURE_SOCKET" ]] && ! rmdir "$PG_FIXTURE_SOCKET"; then
    printf 'Disposable PostgreSQL fixture socket directory could not be removed.\n' >&2
    failed=1
  fi
  if [[ -n "$PG_CONTAINER_ID" ]]; then
    local audit_label
    audit_label="$(docker inspect --format '{{ index .Config.Labels "com.linearbits.learn-audit" }}' "$PG_CONTAINER_ID" 2>/dev/null || true)"
    if [[ "$audit_label" != "$AUDIT_NONCE" ]]; then
      printf 'Refusing to remove a PostgreSQL container without this audit ownership label.\n' >&2
      failed=1
    else
      docker stop "$PG_CONTAINER_ID" >/dev/null 2>&1 || true
      for _ in {1..20}; do
        if ! docker inspect "$PG_CONTAINER_ID" >/dev/null 2>&1; then break; fi
        docker rm -f "$PG_CONTAINER_ID" >/dev/null 2>&1 || true
        sleep 0.25
      done
      if docker inspect "$PG_CONTAINER_ID" >/dev/null 2>&1; then
        printf 'Disposable PostgreSQL container could not be removed.\n' >&2
        failed=1
      fi
    fi
  fi
  for group in "${CHILD_GROUPS[@]:-}"; do
    if [[ -n "$group" ]] && kill -0 -- "-$group" 2>/dev/null; then
      printf 'Owned process group %s is still running after cleanup.\n' "$group" >&2
      failed=1
    fi
  done
  for pid in "${CHILD_PIDS[@]:-}"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      printf 'Owned process %s is still running after cleanup.\n' "$pid" >&2
      failed=1
    fi
  done
  for port in "${OWNED_FIXED_PORTS[@]:-}"; do
    if [[ -n "$port" ]] && lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
      printf 'Owned fixed port %s still has a listener after cleanup.\n' "$port" >&2
      failed=1
    fi
  done
  if [[ "$failed" != "0" ]]; then return 1; fi
  RESOURCES_STOPPED=1
}

remove_audit_directory() {
  if [[ "$AUDIT_DIR_REMOVED" == "1" ]]; then return 0; fi
  case "$AUDIT_DIR" in
    "${TMPDIR:-/tmp}"/web-audit.*) rm -rf -- "$AUDIT_DIR" ;;
    *)
      printf 'Refusing to remove unexpected audit directory: %s\n' "$AUDIT_DIR" >&2
      return 1
      ;;
  esac
  if [[ -e "$AUDIT_DIR" ]]; then
    printf 'Protected audit directory still exists after cleanup: %s\n' "$AUDIT_DIR" >&2
    return 1
  fi
  AUDIT_DIR_REMOVED=1
}

cleanup_interrupt() {
  local signal_status="$1"
  if [[ "$CLEANUP_INTERRUPT_ACTIVE" == "1" ]]; then return 0; fi
  CLEANUP_INTERRUPT_ACTIVE=1
  CLEANUP_SIGNAL_STATUS="$signal_status"
  if ! stop_owned_foreground; then CLEANUP_INTERRUPT_FAILED=1; fi
  CLEANUP_INTERRUPT_ACTIVE=0
}

cleanup() {
  local status="$1"
  if [[ "$CLEANUP_ACTIVE" == "1" ]]; then return 0; fi
  CLEANUP_ACTIVE=1
  trap - EXIT
  trap 'cleanup_interrupt 130' INT
  trap 'cleanup_interrupt 143' TERM
  if ! stop_owned_resources; then status=1; fi
  if [[ "$SECRET_SCAN_READY" == "1" && "$SECRET_SCAN_COMPLETE" != "1" ]]; then
    if run_secret_leak_scan; then
      SECRET_SCAN_COMPLETE=1
    else
      status=1
    fi
  fi
  if ! remove_audit_directory; then status=1; fi
  if [[ "$CLEANUP_INTERRUPT_FAILED" == "1" ]]; then status=1; fi
  if [[ "$CLEANUP_SIGNAL_STATUS" != "0" ]]; then status="$CLEANUP_SIGNAL_STATUS"; fi
  trap - INT TERM
  exit "$status"
}
trap 'cleanup "$?"' EXIT
trap 'cleanup 130' INT
trap 'cleanup 143' TERM

require_commands() {
  local missing=()
  local command_name
  for command_name in "$@"; do
    if ! command -v "$command_name" >/dev/null 2>&1; then missing+=("$command_name"); fi
  done
  if [[ "${#missing[@]}" -gt 0 ]]; then
    printf 'Missing required commands: %s\n' "${missing[*]}" >&2
    exit 1
  fi
}

run_isolated() {
  local status=0
  perl -MPOSIX -e 'POSIX::setsid() or die "setsid: $!"; exec @ARGV or die "exec: $!"' \
    env -i \
    HOME="$HOME" \
    PATH="$PATH" \
    TMPDIR="${TMPDIR:-/tmp}" \
    LANG="${LANG:-C.UTF-8}" \
    CI=1 \
    NO_COLOR=1 \
    FORCE_COLOR=0 \
    LINEAR_LEARN_VITE_ENV_DIR="$AUDIT_VITE_ENV_DIR" \
    LINEAR_LEARN_SKIP_LOCAL_RUNNER_STATE="${AUDIT_LOCAL_RUNNER:-0}" \
    LINEAR_LEARN_LOCAL_CATALOG_URL="$LOCAL_CATALOG_URL" \
    LINEAR_LEARN_REQUIRE_LOOPBACK_NETWORK="$BROWSER_LOCAL_ONLY" \
    RUNNER_SESSION_SECRET="$RUNNER_SECRET" \
    "$@" &
  FOREGROUND_PID=$!
  FOREGROUND_GROUP="$FOREGROUND_PID"
  printf '%s\n' "$FOREGROUND_GROUP" >"$FOREGROUND_GROUP_FILE"
  wait "$FOREGROUND_PID" || status=$?
  if ! stop_owned_foreground; then status=1; fi
  return "$status"
}

run_secret_leak_scan() {
  run_isolated node "$ROOT/scripts/qa/assert-no-secret-leaks.mjs" \
    --secrets-file "$SECRET_SENTINELS_FILE" \
    --exclude-list "$SECRET_EXCLUDE_FILE" \
    -- \
    "$AUDIT_DIR" \
    "$LEARN_DIR/dist" \
    "$ANIM_PACKAGE"
}

wait_http() {
  local name="$1"
  local url="$2"
  local seconds="${3:-120}"
  local started=$SECONDS
  until run_isolated curl -fsS --max-time 3 "$url" >/dev/null 2>&1; do
    if (( SECONDS - started >= seconds )); then
      printf '%s did not become healthy at %s\n' "$name" "$url" >&2
      return 1
    fi
    sleep 1
  done
  printf '[ok] %s\n' "$name"
}

wait_tcp() {
  local name="$1"
  local host="$2"
  local port="$3"
  local seconds="${4:-60}"
  local started=$SECONDS
  until (echo >/dev/tcp/"$host"/"$port") >/dev/null 2>&1; do
    if (( SECONDS - started >= seconds )); then
      printf '%s did not accept TCP connections on %s:%s\n' "$name" "$host" "$port" >&2
      return 1
    fi
    sleep 1
  done
  printf '[ok] %s\n' "$name"
}

assert_port_free() {
  local port="$1"
  local name="$2"
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    printf '%s port %s is already in use; stop that service before the isolated audit.\n' "$name" "$port" >&2
    exit 1
  fi
}

claim_fixed_port() {
  assert_port_free "$1" "$2"
  OWNED_FIXED_PORTS+=("$1")
}

start_logged() {
  local name="$1"
  local log="$2"
  shift 2
  perl -MPOSIX -e 'POSIX::setsid() or die "setsid: $!"; exec @ARGV or die "exec: $!"' \
    "$@" >"$log" 2>&1 &
  local pid=$!
  CHILD_PIDS+=("$pid")
  CHILD_GROUPS+=("$pid")
  printf '[started] %s (pid %s)\n' "$name" "$pid"
}

checkout_fingerprint() {
  local repo="$1"
  (
    cd "$repo"
    git rev-parse HEAD
    git diff --full-index --binary HEAD --
    while IFS= read -r -d '' file; do
      shasum -a 256 -- "$file"
    done < <(git ls-files --others --exclude-standard -z)
  ) | shasum -a 256 | awk '{print $1}'
}

verify_checkout() {
  local name="$1"
  local repo="$2"
  local expected_sha="$3"
  local expected_fingerprint="$4"
  if [[ "$(git -C "$repo" rev-parse HEAD)" != "$expected_sha" ]] || \
    [[ "$(checkout_fingerprint "$repo")" != "$expected_fingerprint" ]]; then
    printf '%s checkout moved during the audit.\n' "$name" >&2
    git -C "$repo" status --short >&2
    exit 1
  fi
}

run_strict_test_lane() {
  local mode="$1"
  local slug="$2"
  local label="$3"
  shift 3
  local log="$AUDIT_DIR/test-lane-$slug.log"
  local status=0
  NO_COLOR=1 FORCE_COLOR=0 "$@" 2>&1 | tee "$log" || status=$?
  if [[ "$status" != "0" ]]; then
    printf '%s failed with status %s.\n' "$label" "$status" >&2
    return "$status"
  fi
  run_isolated node "$ROOT/scripts/qa/testLaneAudit.mjs" "$mode" "$log" "$label"
}

check_runner_attestation_disposition() {
  local log="$AUDIT_DIR/runner-attestation-explain.log"
  local status=0
  run_isolated npm --prefix "$LEARN_DIR" run check:runner-compat-attestation -- --explain \
    >"$log" 2>&1 || status=$?
  if [[ "$status" == "0" ]] && grep -Eq '^skip [a-f0-9]{64}$' "$log"; then
    printf '[ok] runner compatibility attestation disposition: skip\n'
    return 0
  fi
  sed -E 's#([A-Za-z0-9_]*(SECRET|TOKEN|PASSWORD|KEY)[A-Za-z0-9_]*=)[^[:space:]]+#\1[redacted]#Ig' \
    "$log" >&2
  if grep -Eq '^[[:space:]]*must ' "$log"; then
    printf 'Runner compatibility disposition: must-certify. The complete exact certification is intentionally not run by this audit; obtain approval and run it separately.\n' >&2
  else
    printf 'Runner compatibility attestation explanation is unavailable or invalid; certification disposition cannot be proven.\n' >&2
  fi
  exit 1
}

verify_child_processes() {
  local pid
  for pid in "${CHILD_PIDS[@]:-}"; do
    if [[ -z "$pid" ]] || ! kill -0 "$pid" 2>/dev/null; then
      printf 'A required local audit service exited before verification completed.\n' >&2
      exit 1
    fi
  done
}

run_doctor() {
  run_isolated env \
    VITE_LOCAL_CODE_RUNNER="$AUDIT_LOCAL_RUNNER" \
    LEARN_DOCTOR_REQUIRE_ASSETS="$AUDIT_ASSETS" \
    LEARN_DOCTOR_APP_URL="$AUDIT_APP_ORIGIN" \
    LEARN_DOCTOR_API_URL="$AUDIT_API_ORIGIN" \
    LEARN_DOCTOR_ML_URL="$AUDIT_PADML_ORIGIN" \
    LEARN_DOCTOR_ASSET_URL="$AUDIT_CATALOG_ORIGIN" \
    LEARN_DOCTOR_ALLOW_FIXTURE=1 \
    LEARN_DOCTOR_HOCUS_URL="$AUDIT_HOCUSPOCUS_URL" \
    LEARN_DOCTOR_HOCUS_SECRET="$HOCUS_SECRET" \
    LEARN_DOCTOR_SESSION_COOKIE="linear_pad_session=$PRO_COOKIE" \
    LINEAR_ML_API_KEY="$ML_KEY" \
    RUNNER_SESSION_SECRET="$RUNNER_SECRET" \
    node "$ROOT/scripts/qa/learn-doctor.mjs"
}

login_session() {
  local email="$1"
  local password="$2"
  local label="$3"
  local output_variable="$4"
  local payload="$AUDIT_DIR/${label}-login.json"
  local cookie_jar="$AUDIT_DIR/${label}-cookies.txt"
  local status
  local cookie
  printf '{"identifier":"%s","password":"%s"}\n' "$email" "$password" >"$payload"
  chmod 600 "$payload"
  status="$(run_isolated curl -sS -o /dev/null -w '%{http_code}' \
    -c "$cookie_jar" \
    -H 'Content-Type: application/json' \
    -H "Origin: $AUDIT_APP_ORIGIN" \
    --data-binary "@$payload" \
    "$AUDIT_API_ORIGIN/api/auth/login")"
  chmod 600 "$cookie_jar"
  if [[ "$status" != 200 ]]; then
    printf '%s login failed with HTTP %s.\n' "$label" "$status" >&2
    exit 1
  fi
  cookie="$(awk '$6 == "linear_pad_session" { print $7; exit }' "$cookie_jar")"
  if [[ "${#cookie}" -lt 8 ]]; then
    printf '%s login did not return a usable session cookie.\n' "$label" >&2
    exit 1
  fi
  printf -v "$output_variable" '%s' "$cookie"
  printf '%s\n' "$cookie" >>"$SECRET_SENTINELS_FILE"
  printf '[ok] %s test session\n' "$label"
}

write_role_env() {
  local file="$1"
  local role="$2"
  local cookie="$3"
  local route_ids="${4:-}"
  local concurrency="${LEARN_AUDIT_ROUTE_CONCURRENCY:-6}"
  if [[ "$role" == 'free' || "$role" == 'pro' ]]; then
    concurrency="${LEARN_AUDIT_AUTH_ROUTE_CONCURRENCY:-1}"
  fi
  {
    printf 'LINEAR_LEARN_URL=%q\n' "$AUDIT_APP_ORIGIN/"
    printf 'LINEAR_LEARN_API_URL=%q\n' "$AUDIT_API_ORIGIN/"
    printf 'LINEAR_LEARN_SMOKE_ROLE=%q\n' "$role"
    printf 'LINEAR_LEARN_SMOKE_CONCURRENCY=%q\n' "$concurrency"
    printf 'LEARN_ALL_ROUTES_SCREENSHOT_DIR=%q\n' "$AUDIT_DIR/routes-$role"
    if [[ -n "$route_ids" ]]; then
      printf 'LINEAR_LEARN_SMOKE_ROUTES=%q\n' "$route_ids"
    fi
    if [[ -n "$cookie" ]]; then
      printf 'LINEAR_LEARN_SMOKE_SESSION_COOKIE=%q\n' "$cookie"
    fi
  } >"$file"
  chmod 600 "$file"
}

run_role_matrix() {
  local role="$1"
  local env_file="$2"
  local selected_routes="${3:-}"
  local scope='all routes'
  local report="$AUDIT_DIR/routes-$role/report.json"
  if [[ -n "$selected_routes" ]]; then scope='selected routes'; fi
  run_isolated bash -c \
    "set -a && source '$env_file' && set +a && exec npm --prefix '$LEARN_DIR' run check:all-routes"
  run_isolated node --input-type=module - "$report" "$role" "$selected_routes" "$LEARN_DIR" <<'NODE'
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [reportPath, role, selectedRoutes, learnDir] = process.argv.slice(2);
const { acquisitionSeoDetailRoutes, assertCompleteRouteReport, canonicalAppRoutePaths } =
  await import(pathToFileURL(resolve(learnDir, 'scripts/lib/all-routes-smoke-contract.mjs')));
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
const selectedRouteIds = selectedRoutes.split(',').map((id) => id.trim()).filter(Boolean);
const generatedRoutes = selectedRouteIds.length ? [] : acquisitionSeoDetailRoutes(
  JSON.parse(readFileSync(resolve(learnDir, 'public/seo-route-shells.json'), 'utf8')),
  role,
);
const appRoutePaths = selectedRouteIds.length ? [] : canonicalAppRoutePaths(
  readFileSync(resolve(learnDir, 'src/lib/navigation/routeDefs.ts'), 'utf8'),
);
assertCompleteRouteReport(report, { role, selectedRouteIds, generatedRoutes, appRoutePaths });
NODE
  printf '[ok] %s route matrix (%s at 2 viewports)\n' "$role" "$scope"
}

require_commands node npm go uv curl lsof openssl git shasum perl \
  tee grep sed find sort readlink awk rg make
test_postgres_select
require_commands psql createdb dropdb python3
python3 "$ROOT/backend/scripts/prepare-zen-native.py"

if [[ "$(node --version)" != "$EXPECTED_NODE" ]]; then
  printf 'Node %s is required; current runtime is %s.\n' "$EXPECTED_NODE" "$(node --version)" >&2
  exit 1
fi

for setting in "$AUDIT_FAST" "$AUDIT_FAST_WORKFLOW" "$AUDIT_FAST_AUTH_ROUTES" "$SKIP_BACKEND_INTEGRATION" "$AUDIT_HOLD" "$AUDIT_ASSETS" "$AUDIT_DEV" "$ALLOW_DIRTY" "$SKIP_RUNNER_ATTESTATION" "$SKIP_ORPHANS"; do
  if [[ "$setting" != "0" && "$setting" != "1" ]]; then
    die 'LEARN_AUDIT_FAST, LEARN_AUDIT_FAST_WORKFLOW, LEARN_AUDIT_FAST_AUTH_ROUTES, LEARN_AUDIT_SKIP_BACKEND_INTEGRATION, LEARN_AUDIT_HOLD, LEARN_AUDIT_ASSETS, LEARN_AUDIT_DEV, LEARN_AUDIT_ALLOW_DIRTY, LEARN_AUDIT_SKIP_RUNNER_ATTESTATION, and LEARN_AUDIT_SKIP_ORPHANS must be 0 or 1'
  fi
done
case "$AUDIT_LOCAL_RUNNER" in
  0) ;;
  1)
    [[ "$AUDIT_DEV" == "1" ]] || die 'LEARN_AUDIT_LOCAL_RUNNER=1 requires LEARN_AUDIT_DEV=1'
    [[ "$(uname -s)" == Darwin && -x /usr/bin/sandbox-exec ]] || die 'The local runner requires macOS sandbox-exec'
    ;;
  *) die 'LEARN_AUDIT_LOCAL_RUNNER must be 0 or 1' ;;
esac
if [[ "$AUDIT_FAST_WORKFLOW" == "1" && "$AUDIT_FAST" != "1" ]]; then
  die 'LEARN_AUDIT_FAST_WORKFLOW=1 requires LEARN_AUDIT_FAST=1'
fi
if [[ "$AUDIT_FAST_AUTH_ROUTES" == "1" && ( "$AUDIT_FAST" != "1" || "$AUDIT_DEV" != "1" || "$AUDIT_ASSETS" != "1" ) ]]; then
  die 'LEARN_AUDIT_FAST_AUTH_ROUTES=1 requires a fast development audit with isolated assets'
fi
if [[ "$AUDIT_FAST_AUTH_ROUTES" == "1" && "$AUDIT_FAST_AUTH_ROLE" != 'free' && "$AUDIT_FAST_AUTH_ROLE" != 'pro' ]]; then
  die 'LEARN_AUDIT_FAST_AUTH_ROLE must be free or pro for authenticated fast route checks'
fi
if [[ "$AUDIT_FAST_AUTH_ROUTES" != "1" && -n "$AUDIT_FAST_AUTH_ROLE" ]]; then
  die 'LEARN_AUDIT_FAST_AUTH_ROLE requires LEARN_AUDIT_FAST_AUTH_ROUTES=1'
fi
if [[ -n "$AUDIT_FAST_ROUTE_IDS" && "$AUDIT_FAST_AUTH_ROUTES" != "1" ]]; then
  die 'LEARN_AUDIT_FAST_ROUTE_IDS requires LEARN_AUDIT_FAST_AUTH_ROUTES=1'
fi
if [[ "$SKIP_BACKEND_INTEGRATION" == "1" && ( "$AUDIT_FAST_WORKFLOW" != "1" || "$AUDIT_DEV" != "1" ) ]]; then
  die 'LEARN_AUDIT_SKIP_BACKEND_INTEGRATION=1 requires a fast development workflow audit'
fi
if [[ "$ALLOW_DIRTY" == "1" && "$AUDIT_FAST" != "1" && "$AUDIT_DEV" != "1" ]]; then
  die 'LEARN_AUDIT_ALLOW_DIRTY=1 is restricted to LEARN_AUDIT_FAST=1 or explicit LEARN_AUDIT_DEV=1 runs'
fi
if [[ "$AUDIT_FAST" != "1" && "$AUDIT_ASSETS" != "1" ]]; then
  die 'A full functional audit requires the isolated catalog fixture; LEARN_AUDIT_ASSETS=0 is fast-smoke only'
fi
if [[ "$SKIP_RUNNER_ATTESTATION" == "1" && "$AUDIT_DEV" != "1" ]]; then
  die 'LEARN_AUDIT_SKIP_RUNNER_ATTESTATION=1 requires LEARN_AUDIT_DEV=1'
fi
if [[ "$SKIP_ORPHANS" == "1" && "$AUDIT_DEV" != "1" ]]; then
  die 'LEARN_AUDIT_SKIP_ORPHANS=1 requires LEARN_AUDIT_DEV=1'
fi
validate_audit_ports
if [[ "$AUDIT_DEV" == "1" || "$ALLOW_DIRTY" == "1" || "$SKIP_RUNNER_ATTESTATION" == "1" ]]; then
  NON_CERTIFYING=1
fi

for repo in "$ROOT" "$ML_DIR"; do
  if [[ -n "$(git -C "$repo" status --short)" && "$ALLOW_DIRTY" != "1" ]]; then
    printf 'Audit requires a clean checkout: %s\n' "$repo" >&2
    exit 1
  fi
done

PAD_SHA="$(git -C "$ROOT" rev-parse HEAD)"
BACKEND_SHA="$PAD_SHA"
ASSET_SHA="$PAD_SHA"
ML_SHA="$(git -C "$ML_DIR" rev-parse HEAD)"
PAD_FINGERPRINT="$(checkout_fingerprint "$ROOT")"
BACKEND_FINGERPRINT="$PAD_FINGERPRINT"
ASSET_FINGERPRINT="$PAD_FINGERPRINT"
ML_FINGERPRINT="$(checkout_fingerprint "$ML_DIR")"

mkdir -p "$AUDIT_VITE_ENV_DIR" "$PADML_RUN_DIR"

{
  printf '%s\n' \
    "$PG_PASSWORD" \
    "$ADMIN_PASSWORD" \
    "$TEST_PASSWORD" \
    "$HOCUS_SECRET" \
    "$ERP_JWT_SECRET" \
    "$ERP_ENCRYPTION_KEY" \
    "$ENCRYPTION_KEY" \
    "$CREDENTIAL_KEY" \
    "$RUNNER_SECRET"
} >"$SECRET_SENTINELS_FILE"
chmod 600 "$SECRET_SENTINELS_FILE"

if [[ "$AUDIT_LOCAL_RUNNER" == "0" ]]; then
  node --input-type=module - "$RUNNER_STATE_FILE" "$SECRET_SENTINELS_FILE" <<'NODE'
import { appendFile, lstat, readFile } from 'node:fs/promises';

const [statePath, sentinelPath] = process.argv.slice(2);
let state;
try {
  state = await lstat(statePath);
} catch (error) {
  if (error?.code === 'ENOENT') process.exit(0);
  throw error;
}
if (!state.isFile() || state.isSymbolicLink() || (state.mode & 0o077) !== 0) {
  throw new Error('Runner state must be a protected regular file before its auth token is loaded.');
}
let token = '';
for (const line of (await readFile(statePath, 'utf8')).split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const equals = trimmed.indexOf('=');
  if (equals <= 0 || trimmed.slice(0, equals).trim() !== 'CODE_RUNNER_AUTH_TOKEN') continue;
  const value = trimmed.slice(equals + 1).trim();
  if (value) token = value;
}
if (token && token.length < 8) {
  throw new Error('Loaded runner auth token is too short to be used as a leak sentinel.');
}
if (token) await appendFile(sentinelPath, `${token}\n`, { mode: 0o600 });
NODE
fi

{
  printf '%s\n' \
    "$SECRET_SENTINELS_FILE" \
    "$SECRET_EXCLUDE_FILE" \
    "$AUDIT_VITE_ENV_DIR" \
    "$PG_ENV_FILE" \
    "$AUDIT_DIR/postgres-password" \
    "$AUDIT_DIR/postgres-data" \
    "$BACKEND_ENV_FILE" \
    "$PGPASS_FILE" \
    "$AUDIT_DIR/free-login.json" \
    "$AUDIT_DIR/pro-login.json" \
    "$AUDIT_DIR/admin-login.json" \
    "$AUDIT_DIR/logout-login.json" \
    "$AUDIT_DIR/free-cookies.txt" \
    "$AUDIT_DIR/pro-cookies.txt" \
    "$AUDIT_DIR/admin-cookies.txt" \
    "$AUDIT_DIR/logout-cookies.txt" \
    "$AUDIT_DIR/public-route.env" \
    "$AUDIT_DIR/free-route.env" \
    "$AUDIT_DIR/pro-route.env" \
    "$PADML_VENV" \
    "$ROOT/.local/piston-linode"
} >"$SECRET_EXCLUDE_FILE"
chmod 600 "$SECRET_EXCLUDE_FILE"
SECRET_SCAN_READY=1

claim_fixed_port "$AUDIT_APP_PORT" 'Learn frontend'
claim_fixed_port "$AUDIT_API_PORT" 'Pad API'
claim_fixed_port "$AUDIT_HOCUSPOCUS_PORT" 'Hocuspocus'
claim_fixed_port "$AUDIT_PADML_PORT" 'PadML'
if [[ "$AUDIT_ASSETS" == "1" ]]; then
  claim_fixed_port "$AUDIT_CATALOG_PORT" 'Catalog fixture'
fi
if [[ "$AUDIT_FAST" != "1" ]]; then
  claim_fixed_port "$AUDIT_REGRESSION_PORT" 'Bruno API'
  claim_fixed_port "$AUDIT_REGRESSION_SMTP_PORT" 'Bruno SMTP'
fi

printf 'Pad SHA: %s\n' "$PAD_SHA"
printf 'Backend SHA: %s\n' "$BACKEND_SHA"
printf 'Asset SHA: %s\n' "$ASSET_SHA"
printf 'PadML SHA: %s\n' "$ML_SHA"

if [[ "$SKIP_RUNNER_ATTESTATION" == "1" ]]; then
  printf '[skip] runner compatibility attestation disposition (development-only; non-certifying)\n'
else
  check_runner_attestation_disposition
fi

unset TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL
if [[ -n "$test_postgres_bin" ]]; then
  if [[ "$AUDIT_FAST" == 0 || ( "$AUDIT_FAST_WORKFLOW" == 1 && "$SKIP_BACKEND_INTEGRATION" == 0 ) ]] &&
    [[ -f "$ROOT/../linear-job/backend/go.mod" && -f "$ROOT/../linear-erp/backend/go.mod" ]]; then
    PG_FIXTURE_SOCKET="$(mktemp -d /tmp/linear-jobs.XXXXXXXX)"
  fi
  test_postgres_start_native "$AUDIT_DIR" postgres "$PG_PASSWORD" linear_learn_audit "$PG_FIXTURE_SOCKET"
  if [[ -n "$PG_FIXTURE_SOCKET" ]]; then
    test_postgres_jobs_fixtures "$PG_FIXTURE_SOCKET" postgres "$PG_PASSWORD"
  fi
  PG_PORT="$test_postgres_port"
  pg_connection=(env "PGPASSFILE=$PGPASS_FILE" PGSSLMODE=disable PGHOST=127.0.0.1 "PGPORT=$PG_PORT")
else
  {
    printf 'POSTGRES_PASSWORD=%s\n' "$PG_PASSWORD"
    printf 'POSTGRES_DB=linear_learn_audit\n'
  } >"$PG_ENV_FILE"
  chmod 600 "$PG_ENV_FILE"

  if ! docker run --rm -d --platform linux/amd64 --name "$PG_CONTAINER_NAME" \
    --label "com.linearbits.learn-audit=$AUDIT_NONCE" \
    --env-file "$PG_ENV_FILE" \
    -p 127.0.0.1::5432 \
    postgres:18 >"$AUDIT_DIR/postgres-container-id" 2>"$AUDIT_DIR/postgres-start.log"; then
    sed -E 's#(password=)[^ ]+#\1[redacted]#Ig' "$AUDIT_DIR/postgres-start.log" >&2
    die 'PostgreSQL 18 container failed to start'
  fi
  PG_CONTAINER_ID="$(tr -d '\r\n' <"$AUDIT_DIR/postgres-container-id")"
  if [[ ! "$PG_CONTAINER_ID" =~ ^[a-f0-9]{64}$ ]]; then
    die 'PostgreSQL 18 container returned an invalid ownership ID'
  fi
  if [[ "$(docker inspect --format '{{ index .Config.Labels "com.linearbits.learn-audit" }}' "$PG_CONTAINER_ID")" != "$AUDIT_NONCE" ]]; then
    die 'PostgreSQL 18 container ownership label mismatch'
  fi

  PG_READY_COUNT=0
  for _ in {1..90}; do
    if docker exec "$PG_CONTAINER_ID" psql -U postgres -d linear_learn_audit -Atc 'select 1' \
      >/dev/null 2>&1; then
      PG_READY_COUNT=$((PG_READY_COUNT + 1))
      if [[ "$PG_READY_COUNT" == "2" ]]; then break; fi
    else
      PG_READY_COUNT=0
    fi
    sleep 1
  done
  if [[ "$PG_READY_COUNT" != "2" ]]; then
    die 'PostgreSQL 18 did not become stably ready with the disposable database'
  fi
  PG_PORT="$(docker port "$PG_CONTAINER_ID" 5432/tcp | awk -F: 'NR==1 {print $NF}')"
  pg_connection=(docker exec "$PG_CONTAINER_ID")
fi
DATABASE_URL="postgres://postgres:${PG_PASSWORD}@127.0.0.1:${PG_PORT}/linear_learn_audit?sslmode=disable"
printf '127.0.0.1:%s:*:postgres:%s\n' "$PG_PORT" "$PG_PASSWORD" >"$PGPASS_FILE"
chmod 600 "$PGPASS_FILE"

run_isolated make -C "$ROOT" db-check
if ! run_isolated env DATABASE_URL="$DATABASE_URL" PLATFORM_ADMIN_EMAIL="$ADMIN_EMAIL" SEED_CONTENT=1 \
  "$ROOT/scripts/migrate-db.sh" >"$AUDIT_DIR/migrate-first.log" 2>&1; then
  tail -80 "$AUDIT_DIR/migrate-first.log" >&2
  exit 1
fi
if ! run_isolated env DATABASE_URL="$DATABASE_URL" PLATFORM_ADMIN_EMAIL="$ADMIN_EMAIL" SEED_CONTENT=1 \
  "$ROOT/scripts/migrate-db.sh" >"$AUDIT_DIR/migrate-second.log" 2>&1; then
  tail -80 "$AUDIT_DIR/migrate-second.log" >&2
  exit 1
fi
printf '[ok] PostgreSQL 18 migrations and seeds applied twice\n'

seed_audit_embeddings() {
  local database="$1" count
  case "$database" in
    linear_learn_audit|linear_learn_audit_test) ;;
    *) die 'Embedding fixtures require a disposable Learn audit database' ;;
  esac
  count="$(run_isolated "${pg_connection[@]}" psql -X -U postgres --dbname="$database" \
    --tuples-only --no-align --set ON_ERROR_STOP=1 --command="
      with seeded as (
        update learn.items
        set embedding = case id
              when 'binary-search' then array[1,0]::float8[]
              when 'max-subarray-sum-k' then array[0.8,0.2]::float8[]
              else array[0.7,0.3]::float8[] end,
            embedding_dimensions = 2, embedding_model = 'local-audit-fixture-v1'
        where id in ('binary-search', 'max-subarray-sum-k', 'prep-arrays-two-sum')
          and embedding_dimensions = 0 and archived_at is null and published_at is not null
        returning id
      ) select count(*) from seeded")" || return 1
  [[ "$count" == 3 ]] || die 'Unable to seed three local similarity fixtures'
  printf '[ok] local similarity fixtures in %s (hosted embedding provider disabled)\n' "$database"
}

seed_audit_embeddings linear_learn_audit

ML_KEY="$(openssl rand -hex 24)"
printf '%s\n' "$ML_KEY" >>"$SECRET_SENTINELS_FILE"

(
  cd "$ML_DIR"
  run_isolated env UV_PROJECT_ENVIRONMENT="$PADML_VENV" \
    uv sync --frozen --no-dev --package linearml-pad
)
printf '[ok] isolated PadML runtime\n'
# Positional parameters expand in the isolated child shell, not this audit shell.
# shellcheck disable=SC2016
start_logged PadML "$AUDIT_DIR/padml.log" env -i \
  HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" \
  LINEAR_ML_API_KEY="$ML_KEY" \
  LINEAR_ML_ENVIRONMENT=test \
  bash -c 'cd "$1"; shift; exec "$@"' audit-padml "$PADML_RUN_DIR" \
  "$PADML_VENV/bin/linear-ml-pad" serve --host 127.0.0.1 --port "$AUDIT_PADML_PORT"
wait_http 'PadML liveness' "$AUDIT_PADML_ORIGIN/healthz" 180
wait_http 'PadML readiness' "$AUDIT_PADML_ORIGIN/readyz" 180

run_isolated npm --prefix "$ROOT/linear-services/hocuspocus" ci --ignore-scripts \
  >"$AUDIT_DIR/hocuspocus-install.log"
start_logged Hocuspocus "$AUDIT_DIR/hocuspocus.log" env -i \
  HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" \
  HOCUSPOCUS_PORT="$AUDIT_HOCUSPOCUS_PORT" HOCUSPOCUS_BIND=127.0.0.1 \
  HOCUSPOCUS_AUTH_SECRET="$HOCUS_SECRET" \
  DATABASE_URL="$DATABASE_URL" \
  HOCUSPOCUS_ALLOWED_ORIGINS="$AUDIT_APP_ORIGIN" \
  HOCUSPOCUS_AUTHZ_URL="$AUDIT_API_ORIGIN/api/collab/authz" \
  npm --prefix "$ROOT/linear-services/hocuspocus" start
wait_tcp 'Hocuspocus listener' 127.0.0.1 "$AUDIT_HOCUSPOCUS_PORT" 60

if [[ "$AUDIT_ASSETS" == "1" ]]; then
  start_logged 'Catalog fixture' "$AUDIT_DIR/catalog-assets.log" env -i \
    HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" \
    ASSETS_CDN_PORT="$AUDIT_CATALOG_PORT" ASSETS_ALLOW_PROD_FALLBACK=0 ASSETS_FIXTURE_MODE=1 \
    node "$ROOT/scripts/assets-serve.mjs"
  wait_http 'Catalog fixture' "$AUDIT_CATALOG_ORIGIN/healthz" 60
  run_isolated node --input-type=module - "$AUDIT_CATALOG_ORIGIN/healthz" <<'NODE'
const [healthUrl] = process.argv.slice(2);
const health = await fetch(healthUrl).then((response) => response.json());
if (health.productionFallback !== false || health.fixtureMode !== true || health.proxy !== null) {
  throw new Error('catalog fixture did not prove a local-only configuration');
}
NODE
  LOCAL_CATALOG_URL="$AUDIT_CATALOG_ORIGIN"
  BROWSER_LOCAL_ONLY=1
  printf '[ok] catalog media is local-only; production fallback disabled\n'
fi

{
  printf 'PORT=%s\n' "$AUDIT_API_PORT"
  printf 'DATABASE_URL=%s\n' "$DATABASE_URL"
  printf 'RUN_MIGRATIONS=true\nRUN_CONTENT_SEED=true\nAPP_ENV=development\n'
  printf 'PAD_EXTENSION_CATALOG=%q\n' "$BACKEND_DIR/packs/catalog.json"
  # Exhaustive route sweeps cold-load ~50 reads per Pro page; rate-limit behavior
  # is verified independently by the backend tests with production budgets.
  printf 'API_RATE_LIMIT=1000\n'
  printf 'LINEARBITS_LOCAL_AI_KEYS=off\n'
  printf 'APP_URL=%s\nAPI_PUBLIC_URL=%s\n' "$AUDIT_APP_ORIGIN" "$AUDIT_API_ORIGIN"
  printf 'ALLOWED_ORIGINS=%s,http://localhost:%s\n' "$AUDIT_APP_ORIGIN" "$AUDIT_APP_PORT"
  printf 'PLATFORM_ADMIN_EMAIL=%s\nPLATFORM_ADMIN_PASSWORD=%s\n' "$ADMIN_EMAIL" "$ADMIN_PASSWORD"
  printf 'SEED_TEST_USER_PASSWORD=%s\nBILLING_DEV_UNLOCK=0\n' "$TEST_PASSWORD"
  printf 'HOCUSPOCUS_AUTH_SECRET=%s\n' "$HOCUS_SECRET"
  printf 'ERP_ENABLED=true\nJWT_SECRET=%s\n' "$ERP_JWT_SECRET"
  printf 'APP_ENCRYPTION_KEY=%s\n' "$ERP_ENCRYPTION_KEY"
  printf 'RUNNER_SESSION_SECRET=%s\n' "$RUNNER_SECRET"
  printf 'LINEAR_ML_PAD_BASE_URL=%s\nLINEAR_ML_PAD_API_KEY=%s\n' "$AUDIT_PADML_ORIGIN" "$ML_KEY"
  printf 'SECRETS_ENCRYPTION_KEY=%s\nCREDENTIAL_SIGNING_KEY=%s\n' "$ENCRYPTION_KEY" "$CREDENTIAL_KEY"
} >"$BACKEND_ENV_FILE"
chmod 600 "$BACKEND_ENV_FILE"
start_logged 'Pad API' "$AUDIT_DIR/backend.log" env -i \
  HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" \
  bash -c \
  "set -a && source '$BACKEND_ENV_FILE' && set +a && exec go -C '$BACKEND_DIR' run -tags 'erp_embedded ext_study_journal jobs_embedded' ./cmd/server -addr '127.0.0.1:$AUDIT_API_PORT'"
wait_http 'Pad API liveness' "$AUDIT_API_ORIGIN/healthz" 180
wait_http 'Pad API readiness' "$AUDIT_API_ORIGIN/readyz" 180

updated_profiles="$(run_isolated env PGPASSFILE="$PGPASS_FILE" psql \
  --host 127.0.0.1 --port "$PG_PORT" --username postgres --dbname linear_learn_audit \
  --tuples-only --no-align --set ON_ERROR_STOP=1 \
  --command "insert into billing.accounts (user_id, plan_id, subscription_status, billing_interval, billing_price_book) select id, 'pro', 'active', 'month', 'standard' from identity.users where lower(email)='test2@linearbits.com' on conflict (user_id) do update set plan_id=excluded.plan_id, subscription_status=excluded.subscription_status, billing_interval=excluded.billing_interval, billing_price_book=excluded.billing_price_book; select concat(count(*) filter (where lower(u.email)='test1@linearbits.com' and u.is_test and coalesce(ba.plan_id, 'free') <> 'pro' and coalesce(ba.subscription_status, '') not in ('active', 'trialing')), '|', count(*) filter (where lower(u.email)='test2@linearbits.com' and u.is_test and ba.plan_id='pro' and ba.subscription_status='active')) from identity.users u left join billing.accounts ba on ba.user_id = u.id where lower(u.email) in ('test1@linearbits.com', 'test2@linearbits.com');")"
if [[ "${updated_profiles##*$'\n'}" != '1|1' ]]; then
  printf 'Unable to prove distinct disposable Free and Pro profiles (counts: %s).\n' "${updated_profiles##*$'\n'}" >&2
  exit 1
fi
printf '[ok] disposable Free and Pro profiles are distinct\n'

FREE_COOKIE=''
PRO_COOKIE=''
ADMIN_COOKIE=''
login_session test1@linearbits.com "$TEST_PASSWORD" free FREE_COOKIE
login_session test2@linearbits.com "$TEST_PASSWORD" pro PRO_COOKIE
login_session "$ADMIN_EMAIL" "$ADMIN_PASSWORD" admin ADMIN_COOKIE
LOGOUT_COOKIE=''
login_session test1@linearbits.com "$TEST_PASSWORD" logout LOGOUT_COOKIE
logout_status="$(run_isolated curl -sS -o /dev/null -w '%{http_code}' \
  -b "$AUDIT_DIR/logout-cookies.txt" -H "Origin: $AUDIT_APP_ORIGIN" \
  -X POST "$AUDIT_API_ORIGIN/api/auth/logout")"
[[ "$logout_status" == 204 ]] || die "logout returned HTTP $logout_status"
logged_out_status="$(run_isolated curl -sS -o /dev/null -w '%{http_code}' \
  -b "$AUDIT_DIR/logout-cookies.txt" "$AUDIT_API_ORIGIN/api/auth/me")"
[[ "$logged_out_status" == 204 ]] || die "logged-out session remained active (HTTP $logged_out_status)"
printf '[ok] logout invalidated only its disposable session\n'

{
  printf 'VITE_API_SERVER_URL=%s\n' "$AUDIT_API_ORIGIN"
  printf 'VITE_PUBLIC_APP_URL=%s\n' "$AUDIT_APP_ORIGIN"
  printf 'VITE_HOCUSPOCUS_URL=%s\n' "$AUDIT_HOCUSPOCUS_URL"
  printf 'VITE_PISTON_URL=/__runner/api/v2\n'
  printf 'VITE_LOCAL_CODE_RUNNER=%s\n' "$AUDIT_LOCAL_RUNNER"
  printf 'VITE_PISTON_LANGUAGES=go,python,java,typescript\n'
  printf 'CODE_RUNNER_RATE_LIMIT_MAX=60\n'
  printf 'VITE_BILLING_DEV_UNLOCK=0\n'
  printf 'VITE_DISABLE_EXTERNAL_FONTS=1\n'
  printf 'VITE_POSTHOG_PROJECT_TOKEN=\n'
  printf 'VITE_POSTHOG_HOST=\n'
  printf 'VITE_POSTHOG_ASSET_HOST=\n'
  printf 'VITE_DISABLE_EXTERNAL_ANALYTICS=1\n'
  printf 'RUNNER_SESSION_SECRET=%s\n' "$RUNNER_SECRET"
  if [[ "$AUDIT_ASSETS" == "1" ]]; then
    printf 'VITE_ASSETS_URL=%s\n' "$AUDIT_CATALOG_ORIGIN"
  fi
} >"$AUDIT_ENV_FILE"
chmod 600 "$AUDIT_ENV_FILE"
sed '/^VITE_ASSETS_URL=/d' "$AUDIT_ENV_FILE" >"$AUDIT_VITE_ENV_DIR/.env.production.local"
printf 'VITE_ASSETS_URL=https://assets.linearbits.com\n' \
  >>"$AUDIT_VITE_ENV_DIR/.env.production.local"
chmod 600 "$AUDIT_VITE_ENV_DIR/.env.production.local"

start_logged 'Learn frontend' "$AUDIT_DIR/frontend.log" \
  env -i HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" \
  LINEAR_LEARN_VITE_ENV_DIR="$AUDIT_VITE_ENV_DIR" \
  LINEAR_LEARN_SKIP_LOCAL_RUNNER_STATE="$AUDIT_LOCAL_RUNNER" \
  npm --prefix "$LEARN_DIR" run dev -- --host 127.0.0.1 --port "$AUDIT_APP_PORT" \
  --strictPort --mode audit
wait_http 'Learn frontend' "$AUDIT_APP_ORIGIN" 120

run_doctor

seed_engagement_integration_profiles() {
  run_isolated env PGPASSFILE="$PGPASS_FILE" psql \
    --host 127.0.0.1 --port "$PG_PORT" --username postgres --dbname linear_learn_audit_test \
    --no-psqlrc --set ON_ERROR_STOP=1 \
    --command "
      with free_u as (
        insert into identity.users (email, display_name, is_anonymous, is_test, email_verified_at)
        values ('audit-integration-free@example.invalid', 'Audit Integration Free', false, false, now())
        returning id
      ), pro_u as (
        insert into identity.users (email, display_name, is_anonymous, is_test, email_verified_at)
        values ('audit-integration-pro@example.invalid', 'Audit Integration Pro', false, false, now())
        returning id
      ), ins_accounts as (
        insert into billing.accounts (user_id, plan_id)
        select id, 'free' from free_u
        union all
        select id, 'pro' from pro_u
      )
      insert into identity.users (display_name, is_anonymous, is_test)
      values ('Audit Integration Guest', true, false);
    " >/dev/null
}

run_backend_integration() {
  local learn_database=linear_learn_audit_test
  local erp_database=linear_erp_audit_test
  local live_database=linear_erp_audit_live_test
  local contract_database=linear_erp_audit_contract_test
  local write_cost_database="linear_pad_cost_test_${AUDIT_NONCE}"
  local database_base="postgres://postgres:${PG_PASSWORD}@127.0.0.1:${PG_PORT}"
  local learn_database_url="$database_base/$learn_database?sslmode=disable"
  local erp_database_url="$database_base/$erp_database?sslmode=disable"
  local live_database_url="$database_base/$live_database?sslmode=disable"
  local contract_database_url="$database_base/$contract_database?sslmode=disable"
  local write_cost_database_url="$database_base/$write_cost_database?sslmode=disable"
  local encryption_key password origin attempts integration_owner_count fixture_database fixture_database_url
  local origin_file="$AUDIT_DIR/erp-openapi-origin"
  local secrets_file="$AUDIT_DIR/erp-fixture-secrets.yaml"
  local -a erp_fixture_env

  encryption_key="$(openssl rand -hex 32)" || return 1
  password="Audit1!$(openssl rand -hex 24)" || return 1
  printf '%s\n' "$encryption_key" "$password" >>"$SECRET_SENTINELS_FILE" || return 1
  printf '{}\n' >"$secrets_file" || return 1
  erp_fixture_env=(
    GOWORK=off APP_ENCRYPTION_KEY="$encryption_key"
    SECRETS_YAML_PATH="$secrets_file" SEED_DEV_USER_PASSWORD="$password"
  )

  # The migration's SET LOCAL does not carry over to the seed and integration pools.
  for fixture_database in "$erp_database" "$learn_database" "$live_database"; do
    fixture_database_url="$database_base/$fixture_database?sslmode=disable"
    run_isolated "${pg_connection[@]}" createdb -U postgres "$fixture_database" || return 1
    run_isolated env "${erp_fixture_env[@]}" APP_ENV=test \
      DATABASE_URL="$fixture_database_url" INTEGRATION_DATABASE_URL="$fixture_database_url" \
      MIGRATE_REQUIRE_INTEGRATION_DATABASE=1 PLATFORM_ADMIN_EMAIL="$ADMIN_EMAIL" \
      go -C "$BACKEND_DIR" run github.com/LinearBits/linear-erp/cmd/migrate || return 1
    run_isolated "${pg_connection[@]}" psql -X -U postgres --set ON_ERROR_STOP=1 \
      --command="ALTER DATABASE \"$fixture_database\" SET search_path TO erp, identity, platform, billing, learn, jobs, collab, video, public" || return 1
  done
  run_isolated "${pg_connection[@]}" createdb -U postgres "$contract_database" || return 1
  run_isolated "${pg_connection[@]}" createdb -U postgres "$write_cost_database" || return 1

  local seed_database_url
  for seed_database_url in "$learn_database_url" "$live_database_url"; do
    run_isolated env "${erp_fixture_env[@]}" APP_ENV=test DATABASE_URL="$seed_database_url" \
      SEED_PROFILE=development SEED_DATA_DIR="$BACKEND_DIR/../../linear-erp/backend/db/seed/data" \
      go -C "$BACKEND_DIR" run github.com/LinearBits/linear-erp/cmd/seed --no-backup || return 1
  done
  run_isolated env "${erp_fixture_env[@]}" APP_ENV=test DATABASE_URL="$learn_database_url" \
    PLATFORM_ADMIN_EMAIL="$ADMIN_EMAIL" SEED_CONTENT=1 "$ROOT/scripts/migrate-db.sh" || return 1
  seed_audit_embeddings "$learn_database" || return 1
  integration_owner_count="$(run_isolated "${pg_connection[@]}" psql -X -U postgres \
    --dbname="$learn_database" --tuples-only --no-align \
    --command="select count(*) from identity.user_roles where role = 'owner'")" || return 1
  [[ "$integration_owner_count" == 0 ]] || die 'Backend integration database already has an owner fixture'
  seed_engagement_integration_profiles || return 1

  start_logged 'ERP OpenAPI fixture' "$AUDIT_DIR/erp-openapi.log" env -i \
    HOME="$HOME" PATH="$PATH" TMPDIR="${TMPDIR:-/tmp}" \
    "${erp_fixture_env[@]}" APP_ENV=development DATABASE_URL="$live_database_url" \
    JWT_SECRET="$ERP_JWT_SECRET" CORS_ORIGINS="$AUDIT_APP_ORIGIN" \
    ERP_AUDIT_ORIGIN_FILE="$origin_file" \
    go -C "$BACKEND_DIR" test -tags=learn_openapi_audit -count=1 -timeout=0 \
      -run '^TestServeLearnAuditOpenAPI$' github.com/LinearBits/linear-erp/internal/platform/app || return 1
  for (( attempts = 0; attempts < 180; attempts += 1 )); do
    if [[ -s "$origin_file" ]]; then break; fi
    if ! kill -0 "${CHILD_PIDS[${#CHILD_PIDS[@]}-1]}" 2>/dev/null; then break; fi
    sleep 1
  done
  if ! read -r origin <"$origin_file" || [[ ! "$origin" =~ ^http://127\.0\.0\.1:[0-9]+$ ]]; then
    printf 'ERP OpenAPI fixture did not publish its loopback origin; see erp-openapi.log\n' >&2
    return 1
  fi
  wait_http 'ERP OpenAPI fixture' "$origin/readyz" 60 || return 1

  run_isolated env "${erp_fixture_env[@]}" \
    PLATFORM_ADMIN_EMAIL="$ADMIN_EMAIL" \
    TEST_DATABASE_URL="$learn_database_url" \
    TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL="${TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL:-}" \
    TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL="${TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL:-}" \
    JOBTRACE_WRITE_COST_TEST_DATABASE_URL="$write_cost_database_url" \
    ENGAGEMENT_TEST_DATABASE_URL="$learn_database_url" \
    INTEGRATION_DATABASE_URL="$erp_database_url" \
    POS_TEST_DATABASE_URL="$erp_database_url" \
    LOYALTY_TEST_DATABASE_URL="$erp_database_url" \
    PURCHASING_TEST_DATABASE_URL="$erp_database_url" \
    OPENAPI_CONTRACT_DATABASE_URL="$contract_database_url" \
    OPENAPI_CONTRACT_REPORT_PATH="$AUDIT_DIR/openapi-contract.json" \
    OPENAPI_LIVE_BASE_URL="$origin" OPENAPI_LIVE_ORIGIN="$AUDIT_APP_ORIGIN" \
    LINEAR_MCP_CLI="${LINEAR_MCP_CLI:-}" \
    JWT_SECRET="$ERP_JWT_SECRET" \
    LINEAR_ML_PAD_LIVE=1 \
    LINEAR_ML_PAD_BASE_URL="$AUDIT_PADML_ORIGIN" \
    LINEAR_ML_PAD_API_KEY="$ML_KEY" \
    SECRETS_ENCRYPTION_KEY="$ENCRYPTION_KEY" \
    CREDENTIAL_SIGNING_KEY="$CREDENTIAL_KEY" \
    make -C "$ROOT" backend-check-integration
}

run_browser_workflow() {
  run_isolated env \
    LEARN_WORKFLOW_DISPOSABLE=true \
    LEARN_WORKFLOW_BASE_URL="$AUDIT_APP_ORIGIN/" \
    LEARN_WORKFLOW_API_URL="$AUDIT_API_ORIGIN/" \
    LEARN_WORKFLOW_ASSET_URL="$AUDIT_CATALOG_ORIGIN/" \
    LEARN_WORKFLOW_HOCUSPOCUS_URL="$AUDIT_HOCUSPOCUS_URL" \
    LEARN_WORKFLOW_FREE_SESSION_COOKIE="$FREE_COOKIE" \
    LEARN_WORKFLOW_PRO_SESSION_COOKIE="$PRO_COOKIE" \
    LEARN_WORKFLOW_ADMIN_SESSION_COOKIE="$ADMIN_COOKIE" \
    npm --prefix "$LEARN_DIR" run check:workflow:browser
}

if [[ "$AUDIT_FAST_WORKFLOW" == "1" ]]; then
  fast_workflow_status=0
  if ! run_browser_workflow; then
    fast_workflow_status=1
  fi
  if [[ "$SKIP_BACKEND_INTEGRATION" == "1" ]]; then
    printf '[skip] backend integration: reusing unchanged revision evidence in development mode\n'
  elif ! run_backend_integration; then
    fast_workflow_status=1
  fi
  if [[ "$fast_workflow_status" != "0" ]]; then
    die 'Isolated workflow or live-PadML integration failed'
  fi
fi

if [[ "$AUDIT_FAST_AUTH_ROUTES" == "1" ]]; then
  AUTH_ROLE_ENV="$AUDIT_DIR/$AUDIT_FAST_AUTH_ROLE-route.env"
  if [[ "$AUDIT_FAST_AUTH_ROLE" == 'free' ]]; then
    write_role_env "$AUTH_ROLE_ENV" free "$FREE_COOKIE" "$AUDIT_FAST_ROUTE_IDS"
  else
    write_role_env "$AUTH_ROLE_ENV" pro "$PRO_COOKIE" "$AUDIT_FAST_ROUTE_IDS"
  fi
  run_role_matrix "$AUDIT_FAST_AUTH_ROLE" "$AUTH_ROLE_ENV" "$AUDIT_FAST_ROUTE_IDS"
fi

if [[ "$AUDIT_FAST" != "1" ]]; then
  run_isolated make -C "$ROOT" docs-check
  run_isolated npm --prefix "$LEARN_DIR" run check:generated
  run_isolated make -C "$ROOT" app-stage-check
  run_isolated npm --prefix "$LEARN_DIR" run check:knip
  run_isolated npm --prefix "$LEARN_DIR" run typecheck
  run_strict_test_lane node harness-test-lane 'Strict audit harness tests' \
    run_isolated node --test "$ROOT/scripts/qa/testLaneAudit.test.mjs" \
      "$ROOT/scripts/qa/learnFunctionalAuditSource.test.mjs" \
      "$ROOT/scripts/qa/assertNoSecretLeaks.test.mjs" \
      "$ROOT/scripts/assets/assetsServeLocalOnly.test.mjs" \
      "$LEARN_DIR/scripts/smoke/longSessionGate.test.mjs" \
      "$LEARN_DIR/scripts/lib/catalogNetworkPolicy.test.mjs"
  run_strict_test_lane node learn-vitest-parser 'Learn Vitest audit parser tests' \
    run_isolated npm --prefix "$LEARN_DIR" run test:audit:vitest-parser
  run_strict_test_lane vitest learn-vitest 'Learn Vitest suite' \
    run_isolated npm --prefix "$LEARN_DIR" run test:audit:vitest
  run_strict_test_lane node learn-workflow-plan 'Learn workflow audit plan tests' \
    run_isolated npm --prefix "$LEARN_DIR" run test:workflow-audit
  if [[ "$SKIP_RUNNER_ATTESTATION" == "1" ]]; then
    printf '[skip] runner attestation server contract test (development-only; non-certifying)\n'
    run_strict_test_lane node learn-server 'Learn Node server contract tests' \
      run_isolated npm --prefix "$LEARN_DIR" run test:server:dev
  else
    run_strict_test_lane node learn-server 'Learn Node server contract tests' \
      run_isolated npm --prefix "$LEARN_DIR" run test:server
  fi
  if [[ "$SKIP_ORPHANS" == "1" ]]; then
    printf '[skip] check-orphans (development-only; reported separately)\n'
  else
    run_isolated npm --prefix "$LEARN_DIR" run check-orphans
  fi
  run_strict_test_lane vitest shared 'Shared package Vitest suite' \
    run_isolated npm --prefix "$ROOT" run test:shared
  run_isolated npm --prefix "$ROOT" run typecheck:shared
  run_strict_test_lane vitest realtime 'Realtime package Vitest suite' \
    run_isolated npm --prefix "$ROOT" run test:realtime
  run_isolated npm --prefix "$ROOT" run typecheck:realtime
  run_strict_test_lane node go-test-audit-parser 'Go test audit parser tests' \
    run_isolated node --test "$ROOT/scripts/qa/goTestAudit.test.mjs"
  run_strict_test_lane node backend-stress-harness 'Backend stress harness tests' \
    run_isolated npm --prefix "$REGRESSION_DIR" run test:stress-harness
  run_isolated env \
    UV_PROJECT_ENVIRONMENT="$AUDIT_DIR/padml-test-venv" \
    PYTEST_ADDOPTS="-o cache_dir=$AUDIT_DIR/padml-pytest-cache" \
    make -C "$ML_DIR" test
  run_isolated env \
    UV_PROJECT_ENVIRONMENT="$AUDIT_DIR/padml-test-venv" \
    MYPY_CACHE_DIR="$AUDIT_DIR/padml-mypy-cache" \
    make -C "$ML_DIR" typecheck
  run_isolated env \
    UV_PROJECT_ENVIRONMENT="$AUDIT_DIR/padml-test-venv" \
    RUFF_CACHE_DIR="$AUDIT_DIR/padml-ruff-cache" \
    make -C "$ML_DIR" lint
  run_isolated make -C "$ROOT" backend-check
  run_backend_integration
  run_isolated npm --prefix "$ANIM_PACKAGE" run typecheck
  run_strict_test_lane vitest asset-ci 'Animation package Vitest suite' \
    run_isolated npm --prefix "$ANIM_PACKAGE" test
  run_isolated env NODE_OPTIONS=--max-old-space-size=8192 npm --prefix "$LEARN_DIR" run build
  run_isolated npm --prefix "$LEARN_DIR" run check:boot-smoke
  run_isolated npm --prefix "$LEARN_DIR" run check:pwa-offline
  run_isolated env \
    LINEAR_LEARN_URL="$AUDIT_APP_ORIGIN/" \
    LANDING_SCREENSHOT_DIR="$AUDIT_DIR/landing" \
    npm --prefix "$LEARN_DIR" run check:landing-visual
  run_browser_workflow

  run_isolated env \
    PGPASSFILE="$PGPASS_FILE" \
    REGRESSION_REPORT_DIR="$AUDIT_DIR/regression-report" \
    REGRESSION_RUNTIME_DIR="$AUDIT_DIR/regression-runtime" \
    REGRESSION_ORIGIN="$AUDIT_APP_ORIGIN" \
    REGRESSION_DB_HOST=127.0.0.1 REGRESSION_DB_PORT="$PG_PORT" REGRESSION_DB_USER=postgres \
    REGRESSION_PORT="$AUDIT_REGRESSION_PORT" REGRESSION_SMTP_PORT="$AUDIT_REGRESSION_SMTP_PORT" \
    ROUNDS=1 npm --prefix "$REGRESSION_DIR" run test:local
  run_isolated env \
    PGPASSFILE="$PGPASS_FILE" \
    STRESS_REPORT_DIR="$AUDIT_DIR/stress-smoke-report" \
    STRESS_RUNTIME_DIR="$AUDIT_DIR/stress-smoke-runtime" \
    STRESS_ORIGIN="$AUDIT_APP_ORIGIN" \
    STRESS_DB_HOST=127.0.0.1 STRESS_DB_PORT="$PG_PORT" STRESS_DB_USER=postgres \
    STRESS_HOCUSPOCUS_URL="$AUDIT_HOCUSPOCUS_URL" \
    npm --prefix "$REGRESSION_DIR" run stress:smoke
  run_isolated env \
    PGPASSFILE="$PGPASS_FILE" \
    STRESS_REPORT_DIR="$AUDIT_DIR/stress-rate-report" \
    STRESS_RUNTIME_DIR="$AUDIT_DIR/stress-rate-runtime" \
    STRESS_ORIGIN="$AUDIT_APP_ORIGIN" \
    STRESS_DB_HOST=127.0.0.1 STRESS_DB_PORT="$PG_PORT" STRESS_DB_USER=postgres \
    npm --prefix "$REGRESSION_DIR" run stress:rate

  PUBLIC_ROLE_ENV="$AUDIT_DIR/public-route.env"
  FREE_ROLE_ENV="$AUDIT_DIR/free-route.env"
  PRO_ROLE_ENV="$AUDIT_DIR/pro-route.env"
  write_role_env "$PUBLIC_ROLE_ENV" public ''
  write_role_env "$FREE_ROLE_ENV" free "$FREE_COOKIE"
  write_role_env "$PRO_ROLE_ENV" pro "$PRO_COOKIE"
  run_role_matrix public "$PUBLIC_ROLE_ENV"
  run_role_matrix free "$FREE_ROLE_ENV"
  run_role_matrix pro "$PRO_ROLE_ENV"

  run_isolated env \
    LEARN_PERFORMANCE_BASE_URL="$AUDIT_APP_ORIGIN" \
    LEARN_PERFORMANCE_SMOKE_CREDENTIAL="linear_pad_session=$ADMIN_COOKIE" \
    npm --prefix "$LEARN_DIR" run check:learn-performance
  run_isolated env \
    LONG_SESSION_BASE_URL="$AUDIT_APP_ORIGIN" \
    LONG_SESSION_SMOKE_CREDENTIAL="linear_pad_session=$ADMIN_COOKIE" \
    LONG_SESSION_OUTPUT_DIR="$AUDIT_DIR/long-session" \
    npm --prefix "$LEARN_DIR" run check:long-session
fi

if [[ "$AUDIT_FAST" != "1" ]]; then
  run_doctor
fi

verify_child_processes
verify_checkout Pad "$ROOT" "$PAD_SHA" "$PAD_FINGERPRINT"
verify_checkout Backend "$ROOT" "$BACKEND_SHA" "$BACKEND_FINGERPRINT"
verify_checkout Animations "$ROOT" "$ASSET_SHA" "$PAD_FINGERPRINT"
verify_checkout PadML "$ML_DIR" "$ML_SHA" "$ML_FINGERPRINT"

if [[ "$AUDIT_HOLD" == "1" ]]; then
  printf 'Isolated Learn audit stack is ready; protected session evidence is in %s. Press Ctrl+C to stop and remove it.\n' "$AUDIT_DIR"
  while true; do sleep 30; done
fi

stop_owned_resources
run_secret_leak_scan
SECRET_SCAN_COMPLETE=1
remove_audit_directory

if [[ "$AUDIT_FAST_WORKFLOW" == "1" || "$AUDIT_FAST_AUTH_ROUTES" == "1" ]]; then
  printf 'Linear Learn selected fast audit gates passed; full functional certification was not run.\n'
elif [[ "$AUDIT_FAST" == "1" ]]; then
  printf 'Linear Learn isolated stack smoke completed; substantive functional gates were not run and no completion certification is issued.\n'
elif [[ "$NON_CERTIFYING" == "1" ]]; then
  printf 'Linear Learn functional gates completed in non-certifying development mode; a clean rerun is required for completion certification.\n'
else
  printf 'Linear Learn isolated functional audit passed.\n'
fi
