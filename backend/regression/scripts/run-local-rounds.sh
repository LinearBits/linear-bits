#!/usr/bin/env bash
set -Eeuo pipefail

collection_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
service_root="$(cd "${collection_root}/.." && pwd)"
round_total="${ROUNDS:-5}"
regression_port="${REGRESSION_PORT:-18070}"
smtp_port="${REGRESSION_SMTP_PORT:-18073}"
regression_origin="${REGRESSION_ORIGIN:-http://127.0.0.1:4321}"
regression_db_host="${REGRESSION_DB_HOST:-127.0.0.1}"
regression_db_port="${REGRESSION_DB_PORT:-5432}"
regression_db_user="${REGRESSION_DB_USER:-$(id -un)}"
admin_email="regression-admin@linearbits.com"
admin_password="Bruno-Regression-Only-2026!"
learner_password="Bruno-Learner-Only-2026!"
credential_signing_key="$(openssl rand -base64 32)"
secrets_encryption_key="$(openssl rand -base64 32)"
erp_jwt_secret="$(openssl rand -hex 32)"
erp_encryption_key="$(openssl rand -hex 32)"
runtime_dir="${REGRESSION_RUNTIME_DIR:-${collection_root}/.runtime}"
run_id="$(date -u +%Y%m%dT%H%M%SZ)-$$-regression"
report_dir="${REGRESSION_REPORT_DIR:-${collection_root}/reports/regression/${run_id}}"
server_pid=""
smtp_pid=""
active_database=""
active_marker=""
active_round=""
server_log=""

if ! [[ "${round_total}" =~ ^[1-9][0-9]*$ ]]; then
  echo "ROUNDS must be a positive integer" >&2
  exit 2
fi
if ! [[ "${regression_port}" =~ ^[0-9]+$ ]] || ((regression_port < 1 || regression_port > 65535)); then
  echo "REGRESSION_PORT must be between 1 and 65535" >&2
  exit 2
fi
if ! [[ "${smtp_port}" =~ ^[0-9]+$ ]] || ((smtp_port < 1 || smtp_port > 65535)); then
  echo "REGRESSION_SMTP_PORT must be between 1 and 65535" >&2
  exit 2
fi
if ! [[ "${regression_db_port}" =~ ^[0-9]+$ ]]; then
  echo "REGRESSION_DB_PORT must be numeric" >&2
  exit 2
fi
case "${regression_db_host}" in
  127.0.0.1|localhost|::1) ;;
  *) echo "REGRESSION_DB_HOST must be loopback; received ${regression_db_host}" >&2; exit 2 ;;
esac
if [[ "${regression_port}" == "${smtp_port}" ]]; then
  echo "REGRESSION_PORT and REGRESSION_SMTP_PORT must differ" >&2
  exit 2
fi
if [[ -e "${report_dir}" ]]; then
  echo "refusing to overwrite existing regression report directory: ${report_dir}" >&2
  exit 2
fi
if [[ "${runtime_dir}" != /* ]]; then
  echo "REGRESSION_RUNTIME_DIR must be an absolute path" >&2
  exit 2
fi

cleanup_round() {
  local sanitize_status=0
  if [[ -n "${server_pid}" ]]; then
    kill "${server_pid}" 2>/dev/null || true
    wait "${server_pid}" 2>/dev/null || true
    server_pid=""
  fi
  if [[ -n "${active_round}" ]]; then
    local evidence_files=()
    for evidence_file in \
      "${report_dir}/round-${active_round}.json" \
      "${report_dir}/round-${active_round}.xml" \
      "${report_dir}/round-${active_round}-server.log" \
      "${report_dir}/round-${active_round}-routes.json"; do
      if [[ -f "${evidence_file}" ]]; then evidence_files+=("${evidence_file}"); fi
    done
    if ((${#evidence_files[@]} > 0)) && ! node "${collection_root}/scripts/sanitize-evidence.mjs" \
      --root "${collection_root}" \
      --summary "${report_dir}/round-${active_round}-redaction.json" \
      "${evidence_files[@]}"; then
      sanitize_status=1
    fi
    active_round=""
    server_log=""
  fi
  if [[ -n "${active_database}" ]]; then
    if [[ "${active_database}" != linear_pad_bruno_* ]]; then
      echo "refusing to drop unexpected database: ${active_database}" >&2
      exit 3
    fi
    marker="$(psql "${db_args[@]}" --dbname postgres --tuples-only --no-align --command "SELECT COALESCE(shobj_description(oid, 'pg_database'), '') FROM pg_database WHERE datname = '${active_database}'" | tr -d '[:space:]')"
    if [[ "${marker}" != "${active_marker}" ]]; then
      echo "refusing to drop unmarked regression database ${active_database}" >&2
      return 3
    fi
    dropdb --if-exists "${db_args[@]}" "${active_database}" >/dev/null
    active_database=""
    active_marker=""
  fi
  return "${sanitize_status}"
}

cleanup_all() {
  cleanup_round
  if [[ -n "${smtp_pid}" ]]; then
    kill "${smtp_pid}" 2>/dev/null || true
    wait "${smtp_pid}" 2>/dev/null || true
    smtp_pid=""
  fi
}
trap cleanup_all EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

db_args=(--no-password --host "${regression_db_host}" --port "${regression_db_port}" --username "${regression_db_user}")
psql "${db_args[@]}" --dbname postgres --quiet --command 'SELECT 1' >/dev/null

mkdir -p "${runtime_dir}" "${report_dir}"

cd "${collection_root}"
if [[ ! -x "${collection_root}/node_modules/.bin/bru" ]] || [[ ! -d "${collection_root}/node_modules/ws" ]]; then
  npm ci --ignore-scripts --no-audit --no-fund
fi
npm run check:coverage
npm run test:stress-harness
node "${collection_root}/scripts/port-guard.mjs" assert-free 127.0.0.1 "${regression_port}"
node "${collection_root}/scripts/port-guard.mjs" assert-free 127.0.0.1 "${smtp_port}"
SMTP_STUB_HOST="127.0.0.1" SMTP_STUB_PORT="${smtp_port}" SMTP_STUB_SUMMARY="${report_dir}/smtp-summary.json" \
  node "${collection_root}/scripts/fake-smtp.mjs" >"${report_dir}/smtp.log" 2>&1 &
smtp_pid=$!
node "${collection_root}/scripts/port-guard.mjs" wait-open 127.0.0.1 "${smtp_port}" 10000
if ! kill -0 "${smtp_pid}" 2>/dev/null; then
  echo "local SMTP sink exited during startup" >&2
  tail -n 80 "${report_dir}/smtp.log" >&2
  exit 1
fi

build_tags="$(node "${collection_root}/scripts/server-build-tags.mjs")"
cd "${service_root}"
GOWORK=off GOFLAGS=-mod=readonly go build -tags "${build_tags}" -o "${runtime_dir}/gameserver" ./cmd/server
GOWORK=off GOFLAGS=-mod=readonly go build -tags "${build_tags}" -o "${runtime_dir}/route-mount-check" ./regression/tools/routemountcheck
node "${collection_root}/scripts/write-run-manifest.mjs" "${report_dir}/run-manifest.json" "${round_total}" "${run_id}"

database_url_host="${regression_db_host}"
if [[ "${database_url_host}" == "::1" ]]; then database_url_host="[::1]"; fi

for ((round = 1; round <= round_total; round++)); do
  if ! kill -0 "${smtp_pid}" 2>/dev/null; then
    echo "round ${round}: local SMTP sink is not running" >&2
    tail -n 80 "${report_dir}/smtp.log" >&2
    exit 1
  fi
  node "${collection_root}/scripts/port-guard.mjs" assert-free 127.0.0.1 "${regression_port}"
  active_database="linear_pad_bruno_r${round}_$$_$(date +%s)"
  active_marker="linear-pad-bruno:${run_id}:r${round}"
  createdb "${db_args[@]}" "${active_database}"
  psql "${db_args[@]}" --dbname postgres --quiet --command "COMMENT ON DATABASE \"${active_database}\" IS '${active_marker}'"
  database_url="postgres://${regression_db_user}@${database_url_host}:${regression_db_port}/${active_database}?sslmode=disable"
  base_url="http://127.0.0.1:${regression_port}"
  server_log="${report_dir}/round-${round}-server.log"
  active_round="${round}"

  /usr/bin/env -i \
    PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin" \
    TMPDIR="/tmp" \
    PGPASSFILE="${PGPASSFILE:-}" \
    PORT="${regression_port}" \
    DATABASE_URL="${database_url}" \
    RUN_MIGRATIONS="true" \
    RUN_CONTENT_SEED="true" \
    ALLOWED_ORIGINS="${regression_origin}" \
    TRUST_PROXY_HEADERS="true" \
    PLATFORM_ADMIN_EMAIL="${admin_email}" \
    PLATFORM_ADMIN_PASSWORD="${admin_password}" \
    PLATFORM_ADMIN_DISPLAY_NAME="Bruno Regression Admin" \
    BILLING_DEV_UNLOCK="1" \
    APP_URL="${regression_origin}" \
    APP_BASE_URL="${base_url}" \
    API_PUBLIC_URL="${base_url}" \
    SMTP_HOST="127.0.0.1" \
    SMTP_PORT="${smtp_port}" \
    SMTP_FROM="regression-mail@local.invalid" \
    HOCUSPOCUS_AUTH_SECRET="bruno-local-collab-only" \
    ERP_ENABLED="true" \
    JWT_SECRET="${erp_jwt_secret}" \
    APP_ENCRYPTION_KEY="${erp_encryption_key}" \
    CREDENTIAL_SIGNING_KEY="${credential_signing_key}" \
    SECRETS_ENCRYPTION_KEY="${secrets_encryption_key}" \
    "${runtime_dir}/gameserver" -addr "127.0.0.1:${regression_port}" >"${server_log}" 2>&1 &
  server_pid=$!

  healthy="false"
  for ((attempt = 1; attempt <= 120; attempt++)); do
    if ! kill -0 "${server_pid}" 2>/dev/null; then
      echo "round ${round}: server exited during startup" >&2
      tail -n 80 "${server_log}" >&2
      exit 1
    fi
    if curl --fail --silent --max-time 2 "${base_url}/healthz" >/dev/null 2>&1; then
      healthy="true"
      break
    fi
    sleep 1
  done
  if [[ "${healthy}" != "true" ]]; then
    echo "round ${round}: health check did not pass" >&2
    tail -n 80 "${server_log}" >&2
    exit 1
  fi
  if ! kill -0 "${server_pid}" 2>/dev/null; then
    echo "round ${round}: server exited after health check" >&2
    exit 1
  fi
  # Migration 265 requires email activation and the SMTP sink keeps no links, so
  # every learner this collection signs up would be refused before its flows run.
  # Activation itself is covered by the Go auth tests.
  psql "${db_args[@]}" --dbname "${active_database}" --quiet --command "UPDATE public.site_config SET value = '{\"required\":false}'::jsonb WHERE key = 'accountActivation'"
  psql "${db_args[@]}" --dbname "${active_database}" --set ON_ERROR_STOP=1 --quiet --file "${collection_root}/scripts/verified-fixture-profiles.sql"

  /usr/bin/env -i \
    PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin" \
    TMPDIR="/tmp" \
    PGPASSFILE="${PGPASSFILE:-}" \
    DATABASE_URL="${database_url}" \
    APP_URL="${regression_origin}" \
    APP_BASE_URL="${base_url}" \
    API_PUBLIC_URL="${base_url}" \
    SMTP_HOST="127.0.0.1" \
    SMTP_PORT="${smtp_port}" \
    SMTP_FROM="regression-mail@local.invalid" \
    BILLING_DEV_UNLOCK="1" \
    HOCUSPOCUS_AUTH_SECRET="bruno-local-collab-only" \
    ERP_ENABLED="true" \
    JWT_SECRET="${erp_jwt_secret}" \
    APP_ENCRYPTION_KEY="${erp_encryption_key}" \
    CREDENTIAL_SIGNING_KEY="${credential_signing_key}" \
    SECRETS_ENCRYPTION_KEY="${secrets_encryption_key}" \
    "${runtime_dir}/route-mount-check" \
      "${collection_root}/90-contract-surface/route-map.json" \
      "${report_dir}/round-${round}-routes.json"

  bruno_args=(
    run
    --env local
    --env-var "baseUrl=${base_url}"
    --env-var "origin=${regression_origin}"
    --env-var "adminEmail=${admin_email}"
    --env-var "adminPassword=${admin_password}"
    --env-var "learnerPassword=${learner_password}"
    --disable-cookies
    --tests-only
    --reporter-json "${report_dir}/round-${round}.json"
    --reporter-junit "${report_dir}/round-${round}.xml"
    --reporter-skip-all-headers
    --reporter-skip-body
  )
  if [[ "${REGRESSION_BAIL:-1}" != "0" ]]; then
    bruno_args+=(--bail)
  fi
  set +e
  (cd "${collection_root}" && "${collection_root}/node_modules/.bin/bru" "${bruno_args[@]}")
  bruno_status=$?
  set -e

  cleanup_round
  if [[ "${bruno_status}" -ne 0 ]]; then
    echo "round ${round}: Bruno regression failed; see ${report_dir}/round-${round}.json" >&2
    exit "${bruno_status}"
  fi
  echo "round ${round}/${round_total}: PASS"
done

cleanup_all
trap - EXIT INT TERM
npm --prefix "${collection_root}" run summarize:reports -- "${report_dir}" "${report_dir}/summary.md"
node "${collection_root}/scripts/sanitize-evidence.mjs" --check --root "${collection_root}" "${report_dir}"
if rg -l -F -e "${admin_password}" -e "${learner_password}" -e "session_token" -e "Set-Cookie" "${report_dir}"; then
  echo "redaction gate failed: credential or cookie marker found in reports" >&2
  exit 1
fi
if rg -n '\bpanic\b|"level":"FATAL"' "${report_dir}"/round-*-server.log; then
  echo "server log gate failed" >&2
  exit 1
fi
echo "all ${round_total} rounds passed; reports: ${report_dir}"
