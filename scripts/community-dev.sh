#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$root"
state="${PAD_DEV_STATE_DIR:-$root/.local/community}"
[[ "$state" == /* ]] || state="$root/$state"
database_url="${PAD_DEV_DATABASE_URL:-}"
redis_url="${PAD_DEV_REDIS_URL:-}"
app_port="${PAD_DEV_WEB_PORT:-4431}"
api_port="${PAD_DEV_API_PORT:-8170}"
catalog_port="${PAD_DEV_CATALOG_PORT:-4490}"
app_origin="http://127.0.0.1:$app_port"
api_origin="http://127.0.0.1:$api_port"
catalog_origin="http://127.0.0.1:$catalog_port"
admin_email="${PAD_DEV_ADMIN_EMAIL:-community-admin@localhost.example}"
admin_domain="${admin_email##*@}"
pids=()
native_ci=false
native_state=''

fail() {
  printf 'community-dev: %s\n' "$*" >&2
  exit 1
}

for tool in node npm go python3 openssl curl lsof; do
  command -v "$tool" >/dev/null || fail "Install $tool before starting."
done
[[ "$(node -p process.versions.node)" == "$(tr -d '\n' < .nvmrc | sed 's/^v//')" ]] ||
  fail "Activate Node $(cat .nvmrc) with your version manager."
if [[ -z "$database_url" ]]; then
  # The CI smoke test needs a disposable database, just like backend-integration.
  if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
    source "$root/scripts/db/test-postgres.sh"
    test_postgres_select
    if [[ -n "$test_postgres_bin" ]]; then native_ci=true; fi
  fi
  if [[ "$native_ci" == false ]]; then
    command -v docker >/dev/null || fail "Install Docker or set PAD_DEV_DATABASE_URL."
    docker compose version >/dev/null
  fi
else
  PAD_DEV_DATABASE_URL="$database_url" node --input-type=module -e '
    const url = URL.parse(process.env.PAD_DEV_DATABASE_URL);
    const valid = url && url.username && ["postgres:", "postgresql:"].includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && !url.hash &&
      /^\/[a-z][a-z0-9_]*$/i.test(url.pathname) &&
      !["/postgres", "/template0", "/template1"].includes(url.pathname.toLowerCase()) &&
      [...url.searchParams.keys()].every(key => key === "sslmode");
    process.exitCode = valid ? 0 : 1;
  ' || fail "PAD_DEV_DATABASE_URL must include a database user and point to a dedicated loopback PostgreSQL database."
fi
redis_required=false
if [[ -n "$redis_url" ]]; then
  PAD_DEV_REDIS_URL="$redis_url" node --input-type=module -e '
    const url = URL.parse(process.env.PAD_DEV_REDIS_URL);
    const valid = url && ["redis:", "rediss:"].includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && !url.hash;
    process.exitCode = valid ? 0 : 1;
  ' || fail "PAD_DEV_REDIS_URL must point to a dedicated loopback Redis server."
  redis_required=true
fi
for port in "$app_port" "$api_port" "$catalog_port"; do
  [[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] && (( port <= 65535 )) ||
    fail "Ports must be integers between 1 and 65535."
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN -t >/dev/null; then
    fail "Port $port is in use. Set PAD_DEV_WEB_PORT, PAD_DEV_API_PORT, or PAD_DEV_CATALOG_PORT."
  fi
done
[[ "$app_port" != "$api_port" && "$app_port" != "$catalog_port" && "$api_port" != "$catalog_port" ]] ||
  fail "Choose three distinct ports."

umask 077
mkdir -p "$state/vite"
if ! mkdir "$state/running" 2>/dev/null; then
  # A killed terminal or a power cut leaves the lock behind; its owner is gone then.
  owner="$(cat "$state/running/pid" 2>/dev/null || true)"
  if [[ ! "$owner" =~ ^[0-9]+$ ]] || kill -0 "$owner" 2>/dev/null; then
    fail "Another instance is running in this checkout${owner:+ (process $owner)}. If none is, delete $state/running."
  fi
  printf 'community-dev: clearing the lock of process %s, which is gone.\n' "$owner" >&2
fi
printf '%s\n' "$$" >"$state/running/pid"
project="linear-pad-community-$(printf '%s' "$root" | openssl dgst -sha256 | awk '{ print substr($NF, 1, 12) }')"
compose=(docker compose --project-name "$project" --env-file "$state/database.env" -f "$root/compose.community.yaml")

cleanup() {
  if (( ${#pids[@]} )); then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
  if [[ -n "${compose_database:-}" && -f "$state/database.env" ]]; then
    env -u PAD_DEV_DB_PASSWORD "${compose[@]}" stop --timeout 10 >/dev/null || true
  fi
  if [[ -n "$native_state" ]]; then
    test_postgres_stop_native && rm -rf -- "$native_state"
  fi
  rm -f "$state/running/pid"
  rmdir "$state/running"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [[ "$native_ci" == false && -z "$database_url" && ! -f "$state/database.env" ]]; then
  printf 'PAD_DEV_DB_PASSWORD=%s\n' "$(openssl rand -hex 24)" >"$state/database.env"
fi
if [[ ! -f "$state/admin-password" ]]; then
  openssl rand -hex 24 >"$state/admin-password"
fi
if [[ ! -f "$state/collab-secret" ]]; then
  openssl rand -hex 32 >"$state/collab-secret"
fi
if [[ ! -f "$state/erp-jwt-secret" ]]; then
  openssl rand -hex 32 >"$state/erp-jwt-secret"
fi
if [[ ! -f "$state/erp-encryption-key" ]]; then
  openssl rand -hex 32 >"$state/erp-encryption-key"
fi
clean=(env -i "HOME=$HOME" "PATH=$PATH" "TMPDIR=${TMPDIR:-/tmp}")
learn_env=("${clean[@]}" "LINEAR_LEARN_VITE_ENV_DIR=$state/vite" CODE_RUNNER_DISABLED=true)

if [[ "${PAD_DEV_SKIP_INSTALL:-0}" == 1 ]]; then
  [[ -x node_modules/.bin/vite && -d linear-services/hocuspocus/node_modules/@hocuspocus/server ]] ||
    fail "Install workspace and collaboration dependencies before setting PAD_DEV_SKIP_INSTALL=1."
else
  "${clean[@]}" node scripts/release/prepare-courses.mjs
  "${learn_env[@]}" npm ci --no-audit --no-fund
  "${clean[@]}" npm ci --prefix linear-services/hocuspocus --no-audit --no-fund
fi
pack_catalog="$state/extension-catalog.json"
"${learn_env[@]}" node scripts/ensure-content-sync.mjs
(
  cd web
  "${learn_env[@]}" \
    ../node_modules/.bin/vite-node scripts/generators/build-pack-catalog.mts "$pack_catalog"
)
"${clean[@]}" python3 backend/scripts/prepare-zen-native.py
build_tags="no_erp ext_study_journal"
erp_enabled="false"
if [[ -f "../linear-erp/backend/go.mod" ]] && grep -q 'github\.com/LinearBits/linear-erp' backend/go.mod; then
  "${clean[@]}" python3 backend/scripts/prepare-zen-native.py ../linear-erp/backend
  build_tags="erp_embedded ext_study_journal"
  erp_enabled="true"
fi
printf '%s\n' "$erp_enabled" >"$state/erp-enabled"
if [[ -f "../linear-job/backend/go.mod" ]] && grep -q 'github\.com/LinearBits/linear-job' backend/go.mod; then
  build_tags="$build_tags jobs_embedded"
else
  build_tags="$build_tags no_jobs"
fi
"${clean[@]}" GOWORK=off go -C backend build -tags "$build_tags" -o "$state/server" ./cmd/server
if [[ "$native_ci" == true ]]; then
  native_state="$(mktemp -d "${TMPDIR:-/tmp}/linear-community.XXXXXXXX")"
  db_password="$(openssl rand -hex 24)"
  test_postgres_start_native "$native_state" postgres "$db_password" linear_pad
  database_url="postgres://postgres:$db_password@127.0.0.1:$test_postgres_port/linear_pad?sslmode=disable"
elif [[ -z "$database_url" ]]; then
  compose_database=1
  env -u PAD_DEV_DB_PASSWORD "${compose[@]}" up --detach --wait postgres
  db_address="$(env -u PAD_DEV_DB_PASSWORD "${compose[@]}" port postgres 5432)"
  [[ "$db_address" =~ ^127\.0\.0\.1:[0-9]+$ ]] || fail "Expected a loopback database port."
  db_password="$(cut -d= -f2 "$state/database.env")"
  database_url="postgres://postgres:$db_password@$db_address/linear_pad?sslmode=disable"
fi

(
  cd backend
  exec "${clean[@]}" \
    APP_ENV=development CODE_RUNNER_DISABLED=true FREE_PRACTICE_ALLOW_CUSTOM_POLICY=true "DATABASE_URL=$database_url" \
    RUN_MIGRATIONS=true RUN_CONTENT_SEED=true LINEARBITS_LOCAL_AI_KEYS=off \
    "API_RATE_LIMIT=${PAD_DEV_API_RATE_LIMIT:-}" \
    "PAD_EXTENSION_CATALOG=$pack_catalog" \
    "APP_URL=$app_origin" "API_PUBLIC_URL=$api_origin" "ALLOWED_ORIGINS=$app_origin" \
    "PLATFORM_ADMIN_EMAIL=$admin_email" "PLATFORM_ADMIN_DOMAIN=$admin_domain" \
    "PLATFORM_ADMIN_PASSWORD=$(<"$state/admin-password")" \
    "TENANT_TOGGLEABLE_PLUGINS=${TENANT_TOGGLEABLE_PLUGINS-*}" \
    "ERP_ENABLED=$erp_enabled" "JWT_SECRET=$(<"$state/erp-jwt-secret")" \
    "APP_ENCRYPTION_KEY=$(<"$state/erp-encryption-key")" \
    "REDIS_URL=$redis_url" "REDIS_REQUIRED=$redis_required" \
    COLLAB_RELAY_EMBEDDED=true "HOCUSPOCUS_AUTH_SECRET=$(<"$state/collab-secret")" \
    "HOCUSPOCUS_SERVER_DIR=$root/linear-services/hocuspocus" \
    "$state/server" -addr "127.0.0.1:$api_port"
) >"$state/api.log" 2>&1 &
pids+=("$!")

"${clean[@]}" ASSETS_ALLOW_PROD_FALLBACK=0 ASSETS_FIXTURE_MODE=1 "ASSETS_CDN_PORT=$catalog_port" \
  node scripts/assets-serve.mjs >"$state/catalog.log" 2>&1 &
pids+=("$!")

(
  cd web
  exec "${learn_env[@]}" "PAD_API_DEV_UPSTREAM=$api_origin" \
    VITE_DISABLE_EXTERNAL_ANALYTICS=1 \
    "VITE_API_SERVER_URL=$api_origin" "VITE_PUBLIC_APP_URL=$app_origin" \
    "VITE_HOCUSPOCUS_URL=ws://127.0.0.1:$api_port/collab" "CATALOG_UPSTREAM=$catalog_origin" \
    "VITE_ASSETS_URL=$catalog_origin" \
    ../node_modules/.bin/vite --host 127.0.0.1 --port "$app_port" --strictPort
) >"$state/learn.log" 2>&1 &
pids+=("$!")

wait_http() {
  local url="$1" pid="$2" log="$3" attempts=0
  until curl --fail --silent --max-time 2 --output /dev/null "$url"; do
    kill -0 "$pid" 2>/dev/null || fail "Service exited. See $log."
    (( attempts += 1 ))
    (( attempts < 180 )) || fail "Service did not become ready. See $log."
    sleep 1
  done
}
wait_http "$api_origin/readyz" "${pids[0]}" "$state/api.log"
if [[ "$erp_enabled" == "true" && -x "$root/scripts/seed-owner-erp.sh" ]]; then
  DATABASE_URL="$database_url" "$root/scripts/seed-owner-erp.sh" >>"$state/erp-seed.log" 2>&1 ||
    printf 'community-dev: warning: owner ERP seed failed (see %s/erp-seed.log)\n' "$state" >&2
fi
wait_http "$catalog_origin/healthz" "${pids[1]}" "$state/catalog.log"
wait_http "$app_origin/" "${pids[2]}" "$state/learn.log"

printf 'Learn: %s\nPad API: %s\nLocal admin: %s\nPassword file: %s/admin-password\n' \
  "$app_origin" "$api_origin" "$admin_email" "$state"
if [[ "$native_ci" == true ]]; then
  printf 'Disposable CI database will be removed on exit.\n'
else
  printf 'Press Ctrl+C to stop. PostgreSQL data is retained.\n'
fi
while :; do
  for pid in "${pids[@]}"; do
    kill -0 "$pid" 2>/dev/null || fail "A service exited. See $state/*.log."
  done
  sleep 2
done
