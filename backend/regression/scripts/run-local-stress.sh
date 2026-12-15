#!/usr/bin/env bash
set -Eeuo pipefail

collection_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
service_root="$(cd "${collection_root}/.." && pwd)"
node_binary="$(command -v node)"
stress_profile="${STRESS_PROFILE:-stress}"
stress_mode="${STRESS_MODE:-load}"
stress_port="${STRESS_PORT:-18071}"
smtp_port="${STRESS_SMTP_PORT:-18072}"
stress_origin="${STRESS_ORIGIN:-http://127.0.0.1:4321}"
stress_db_host="${STRESS_DB_HOST:-127.0.0.1}"
stress_db_port="${STRESS_DB_PORT:-5432}"
stress_db_user="${STRESS_DB_USER:-$(id -un)}"
duration_scale="${STRESS_DURATION_SCALE:-1}"
hocuspocus_url="${STRESS_HOCUSPOCUS_URL:-}"
admin_email="stress-admin@linearbits.com"
admin_password="Stress-Admin-Only-2026!"
learner_password="Stress-Learner-Only-2026!"
credential_signing_key="$(openssl rand -base64 32)"
secrets_encryption_key="$(openssl rand -base64 32)"
erp_jwt_secret="$(openssl rand -hex 32)"
erp_encryption_key="$(openssl rand -hex 32)"
runtime_dir="${STRESS_RUNTIME_DIR:-${collection_root}/.runtime}"
server_pid=""
smtp_pid=""
active_database=""
database_url=""
server_exit_status=""

case "${stress_profile}" in
  smoke|stress|spike|soak) ;;
  *) echo "STRESS_PROFILE must be smoke, stress, spike, or soak" >&2; exit 2 ;;
esac
case "${stress_mode}" in
  load|rate) ;;
  *) echo "STRESS_MODE must be load or rate" >&2; exit 2 ;;
esac
case "${stress_db_host}" in
  127.0.0.1|localhost|::1) ;;
  *) echo "STRESS_DB_HOST must be loopback; received ${stress_db_host}" >&2; exit 2 ;;
esac
if ! [[ "${stress_db_port}" =~ ^[0-9]+$ ]] || ((stress_db_port < 1 || stress_db_port > 65535)); then
  echo "STRESS_DB_PORT must be between 1 and 65535" >&2
  exit 2
fi
if ! [[ "${stress_db_user}" =~ ^[A-Za-z0-9_.-]+$ ]]; then
  echo "STRESS_DB_USER contains unsupported URL characters" >&2
  exit 2
fi
if ! [[ "${duration_scale}" =~ ^([0-9]+([.][0-9]+)?|[.][0-9]+)$ ]] || ! awk -v value="${duration_scale}" 'BEGIN { exit !(value >= 0.05 && value <= 10) }'; then
  echo "STRESS_DURATION_SCALE must be between 0.05 and 10" >&2
  exit 2
fi
if ! [[ "${stress_port}" =~ ^[0-9]+$ ]] || ((stress_port < 1 || stress_port > 65535)); then
  echo "STRESS_PORT must be between 1 and 65535" >&2
  exit 2
fi
if ! [[ "${smtp_port}" =~ ^[0-9]+$ ]] || ((smtp_port < 1 || smtp_port > 65535)); then
  echo "STRESS_SMTP_PORT must be between 1 and 65535" >&2
  exit 2
fi
if [[ "${stress_port}" == "${smtp_port}" ]]; then
  echo "STRESS_PORT and STRESS_SMTP_PORT must differ" >&2
  exit 2
fi
if [[ "${runtime_dir}" != /* ]]; then
  echo "STRESS_RUNTIME_DIR must be an absolute path" >&2
  exit 2
fi
run_id="$(date -u +%Y%m%dT%H%M%SZ)-$$-${stress_profile}-${stress_mode}"
report_dir="${STRESS_REPORT_DIR:-${collection_root}/reports/stress/${run_id}}"
server_log="${report_dir}/server.log"
smtp_log="${report_dir}/smtp.log"
smtp_summary="${report_dir}/smtp-summary.json"
if [[ -e "${report_dir}" ]]; then
  echo "refusing to overwrite existing stress report directory: ${report_dir}" >&2
  exit 2
fi

cleanup() {
  if [[ -n "${server_pid}" ]]; then
    kill "${server_pid}" 2>/dev/null || true
    if wait "${server_pid}" 2>/dev/null; then
      server_exit_status=0
    else
      server_exit_status=$?
    fi
    server_pid=""
  fi
  if [[ -n "${smtp_pid}" ]]; then
    kill "${smtp_pid}" 2>/dev/null || true
    wait "${smtp_pid}" 2>/dev/null || true
    smtp_pid=""
  fi
  if [[ -n "${active_database}" ]]; then
    if [[ "${active_database}" != linear_pad_stress_* ]]; then
      echo "refusing to drop unexpected database: ${active_database}" >&2
      return 3
    fi
    marker="$(psql "${db_args[@]}" --dbname postgres --tuples-only --no-align --command "SELECT COALESCE(shobj_description(oid, 'pg_database'), '') FROM pg_database WHERE datname = '${active_database}'" | tr -d '[:space:]')"
    if [[ "${marker}" != "linear-pad-stress:${run_id}" ]]; then
      echo "refusing to drop unmarked stress database ${active_database}" >&2
      return 3
    fi
    dropdb --if-exists "${db_args[@]}" "${active_database}" >/dev/null
    active_database=""
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

db_args=(--no-password --host "${stress_db_host}" --port "${stress_db_port}" --username "${stress_db_user}")
psql "${db_args[@]}" --dbname postgres --quiet --command 'SELECT 1' >/dev/null

mkdir -p "${runtime_dir}" "${report_dir}"
cd "${collection_root}"
if [[ ! -x "${collection_root}/node_modules/.bin/bru" ]] || [[ ! -d "${collection_root}/node_modules/ws" ]]; then
  npm ci --ignore-scripts --no-audit --no-fund
fi
npm run check:coverage
npm run test:stress-harness
node "${collection_root}/scripts/port-guard.mjs" assert-free 127.0.0.1 "${stress_port}"
node "${collection_root}/scripts/port-guard.mjs" assert-free 127.0.0.1 "${smtp_port}"

active_database="linear_pad_stress_$$_$(date +%s)"
createdb "${db_args[@]}" "${active_database}"
psql "${db_args[@]}" --dbname postgres --quiet --command "COMMENT ON DATABASE \"${active_database}\" IS 'linear-pad-stress:${run_id}'"
database_url_host="${stress_db_host}"
if [[ "${database_url_host}" == "::1" ]]; then database_url_host="[::1]"; fi
database_url="postgres://${stress_db_user}@${database_url_host}:${stress_db_port}/${active_database}?sslmode=disable"

SMTP_STUB_HOST="127.0.0.1" SMTP_STUB_PORT="${smtp_port}" SMTP_STUB_SUMMARY="${smtp_summary}" \
  node "${collection_root}/scripts/fake-smtp.mjs" >"${smtp_log}" 2>&1 &
smtp_pid=$!
node "${collection_root}/scripts/port-guard.mjs" wait-open 127.0.0.1 "${smtp_port}" 10000
if ! kill -0 "${smtp_pid}" 2>/dev/null; then
  echo "local SMTP sink exited during startup" >&2
  tail -n 80 "${smtp_log}" >&2
  exit 1
fi

build_tags="$(node "${collection_root}/scripts/server-build-tags.mjs")"
cd "${service_root}"
GOWORK=off GOFLAGS=-mod=readonly go build -tags "${build_tags}" -o "${runtime_dir}/gameserver-stress" ./cmd/server
base_url="http://127.0.0.1:${stress_port}"
/usr/bin/env -i \
  PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin" \
  TMPDIR="/tmp" \
  PGPASSFILE="${PGPASSFILE:-}" \
  PORT="${stress_port}" \
  DATABASE_URL="${database_url}" \
  DATABASE_MAX_CONNS="25" \
  DATABASE_MIN_CONNS="2" \
  RUN_MIGRATIONS="true" \
  RUN_CONTENT_SEED="true" \
  ALLOWED_ORIGINS="${stress_origin}" \
  TRUST_PROXY_HEADERS="true" \
  PLATFORM_ADMIN_EMAIL="${admin_email}" \
  PLATFORM_ADMIN_PASSWORD="${admin_password}" \
  PLATFORM_ADMIN_DISPLAY_NAME="Local Stress Admin" \
  BILLING_DEV_UNLOCK="1" \
  APP_URL="${stress_origin}" \
  APP_BASE_URL="${base_url}" \
  API_PUBLIC_URL="${base_url}" \
  SMTP_HOST="127.0.0.1" \
  SMTP_PORT="${smtp_port}" \
  SMTP_FROM="stress-mail@local.invalid" \
  HOCUSPOCUS_AUTH_SECRET="stress-local-collab-only" \
  ERP_ENABLED="true" \
  JWT_SECRET="${erp_jwt_secret}" \
  APP_ENCRYPTION_KEY="${erp_encryption_key}" \
  CREDENTIAL_SIGNING_KEY="${credential_signing_key}" \
  SECRETS_ENCRYPTION_KEY="${secrets_encryption_key}" \
  "${runtime_dir}/gameserver-stress" -addr "127.0.0.1:${stress_port}" >"${server_log}" 2>&1 &
server_pid=$!

for ((attempt = 1; attempt <= 120; attempt++)); do
  if ! kill -0 "${server_pid}" 2>/dev/null; then
    echo "stress server exited during startup" >&2
    tail -n 80 "${server_log}" >&2
    exit 1
  fi
  if curl --fail --silent --max-time 2 "${base_url}/healthz" >/dev/null 2>&1; then
    break
  fi
  if ((attempt == 120)); then
    echo "stress server health check did not pass" >&2
    tail -n 80 "${server_log}" >&2
    exit 1
  fi
  sleep 1
done
if ! kill -0 "${server_pid}" 2>/dev/null; then
  echo "stress server exited after health check" >&2
  exit 1
fi
# Migration 265 requires email activation; stress learners have no inbox.
psql "${db_args[@]}" --dbname "${active_database}" --quiet --command "UPDATE public.site_config SET value = '{\"required\":false}'::jsonb WHERE key = 'accountActivation'"
psql "${db_args[@]}" --dbname "${active_database}" --set ON_ERROR_STOP=1 --quiet --file "${collection_root}/scripts/verified-fixture-profiles.sql"

git_sha="$(git -C "${service_root}" rev-parse HEAD)"
git_dirty="false"
if [[ -n "$(git -C "${service_root}" status --porcelain)" ]]; then git_dirty="true"; fi
bruno_version="$("${collection_root}/node_modules/.bin/bru" --version | tail -n 1)"
server_sha256="$(shasum -a 256 "${runtime_dir}/gameserver-stress" | awk '{print $1}')"
go_version="$(go version)"
harness_sha256="$(cd "${collection_root}" && shasum -a 256 \
  stress/*.mjs \
  scripts/run-local-stress.sh \
  scripts/verified-fixture-profiles.sql \
  scripts/fake-smtp.mjs \
  scripts/port-guard.mjs \
  scripts/sanitize-evidence.mjs \
  package.json \
  package-lock.json | shasum -a 256 | awk '{print $1}')"

set +e
/usr/bin/env -i \
  PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin" \
  TMPDIR="/tmp" \
  PGPASSFILE="${PGPASSFILE:-}" \
  STRESS_PROFILE="${stress_profile}" \
  STRESS_MODE="${stress_mode}" \
  STRESS_DURATION_SCALE="${duration_scale}" \
  STRESS_REPORT_DIR="${report_dir}" \
  STRESS_RUN_ID="${run_id}" \
  STRESS_BASE_URL="${base_url}" \
  STRESS_ORIGIN="${stress_origin}" \
  STRESS_ADMIN_EMAIL="${admin_email}" \
  STRESS_ADMIN_PASSWORD="${admin_password}" \
  STRESS_LEARNER_PASSWORD="${learner_password}" \
  STRESS_SERVER_PID="${server_pid}" \
  STRESS_DATABASE_URL="${database_url}" \
  STRESS_SERVER_LOG="${server_log}" \
  STRESS_GIT_SHA="${git_sha}" \
  STRESS_GIT_DIRTY="${git_dirty}" \
  STRESS_BRUNO_VERSION="${bruno_version}" \
  STRESS_SERVER_SHA256="${server_sha256}" \
  STRESS_GO_VERSION="${go_version}" \
  STRESS_HARNESS_SHA256="${harness_sha256}" \
  STRESS_HOCUSPOCUS_URL="${hocuspocus_url}" \
  "${node_binary}" "${collection_root}/stress/run.mjs"
stress_status=$?
set -e

if ! kill -0 "${server_pid}" 2>/dev/null; then
  echo "stress server exited before post-run cleanup" >&2
  stress_status=1
fi
cleanup
trap - EXIT INT TERM
if [[ -z "${server_exit_status}" ]]; then
  echo "stress server shutdown status was not captured" >&2
  stress_status=1
elif [[ -f "${report_dir}/stress-result.json" ]]; then
  set +e
  node "${collection_root}/stress/finalize.mjs" "${report_dir}" "${server_log}" "${collection_root}" "${server_exit_status}"
  finalize_status=$?
  set -e
  if [[ "${finalize_status}" -ne 0 ]]; then stress_status=1; fi
fi
node "${collection_root}/scripts/sanitize-evidence.mjs" \
  --root "${collection_root}" \
  --summary "${report_dir}/stress-redaction.json" \
  "${report_dir}"
if ! node "${collection_root}/scripts/sanitize-evidence.mjs" --check --root "${collection_root}" "${report_dir}"; then
  echo "stress private-evidence gate failed" >&2
  stress_status=1
fi
report_artifacts=()
for artifact in "${report_dir}/stress-result.json" "${report_dir}/stress-report.md" "${report_dir}/stress-junit.xml" "${report_dir}/stress-fatal.json"; do
  if [[ -f "${artifact}" ]]; then report_artifacts+=("${artifact}"); fi
done
if ((${#report_artifacts[@]} == 0)); then
  echo "stress harness produced no machine-readable report" >&2
  stress_status=1
elif rg -l -F -e "${admin_password}" -e "${learner_password}" -e "${database_url}" -e "session_token" -e "Set-Cookie" "${report_dir}"; then
  echo "stress report redaction gate failed" >&2
  stress_status=1
fi
if [[ "${stress_status}" -ne 0 ]]; then
  echo "stress profile failed; evidence: ${report_dir}" >&2
  exit "${stress_status}"
fi
echo "stress profile ${stress_profile}/${stress_mode}: PASS; evidence: ${report_dir}"
