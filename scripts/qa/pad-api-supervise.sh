#!/bin/bash
# Keep the local Pad API (:8070) running after the terminal that started it closes.
# A crash or an accidental kill of the listener starts it again.
# Stop for good with: make backend-stop
set -u

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
RUN_DIR="$ROOT/.local/run"
LOG_DIR="$ROOT/.local/logs"
# Overrides exist so a test can supervise a stand-in server without touching :8070.
PORT="${PAD_API_SUPERVISE_PORT:-8070}"
PIDFILE="${PAD_API_SUPERVISE_PIDFILE:-$RUN_DIR/pad-api.supervisor.pid}"
STOPFILE="${PAD_API_SUPERVISE_STOPFILE:-$RUN_DIR/pad-api.stop}"
LOG="${PAD_API_SUPERVISE_LOG:-$LOG_DIR/pad-api.log}"

mkdir -p "$RUN_DIR" "$LOG_DIR" "$(dirname "$PIDFILE")" "$(dirname "$LOG")" "$(dirname "$STOPFILE")"

supervisor_alive() {
  [[ -f "$PIDFILE" ]] || return 1
  local pid
  pid="$(cat "$PIDFILE" 2>/dev/null || true)"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

health_ok() {
  curl -fsS --max-time 2 "http://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1
}

free_port() {
  local pids
  pids="$(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null | tr '\n' ' ' | sed 's/[[:space:]]*$//')"
  [[ -z "$pids" ]] && return 0
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null || true
  local _
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 0.2
    pids="$(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null | tr '\n' ' ' | sed 's/[[:space:]]*$//')"
    [[ -z "$pids" ]] && return 0
  done
  # shellcheck disable=SC2086
  kill -9 $pids 2>/dev/null || true
}

wait_health() {
  local missing=0 _
  for _ in $(seq 1 180); do
    if health_ok; then
      return 0
    fi
    if supervisor_alive; then
      missing=0
    else
      # The pidfile is written after the daemon fork. Give that a moment,
      # then treat a missing supervisor as a failed start.
      missing="$((missing + 1))"
      if [[ "$missing" -gt 15 ]]; then
        return 1
      fi
    fi
    sleep 1
  done
  return 1
}

stop_supervisor() {
  touch "$STOPFILE"
  if supervisor_alive; then
    local pid
    pid="$(cat "$PIDFILE")"
    kill -TERM "$pid" 2>/dev/null || true
    local _
    for _ in $(seq 1 50); do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.1
    done
    kill -KILL "$pid" 2>/dev/null || true
  fi
  rm -f "$PIDFILE"
  free_port
}

start_child() {
  # New process group (no tty required) so stopping the API also stops the
  # gameserver that `go run` spawns, without signaling this supervisor.
  python3 -c 'import os, sys; os.setpgrp(); os.execvp(sys.argv[1], sys.argv[1:])' \
    /bin/bash -c '
      # The local DB holds learner profiles, and the email workers would mail
      # them. Both transports stay off unless PAD_API_SEND_MAIL=1.
      mail_off() {
        if [ "${PAD_API_SEND_MAIL:-}" != "1" ]; then export RESEND_API_KEY= SMTP_HOST=; fi
      }
      if [ -n "${PAD_API_SUPERVISE_COMMAND:-}" ]; then
        mail_off
        exec bash -c "$PAD_API_SUPERVISE_COMMAND"
      fi
      cd "$1/backend" || exit 1
      # Caller exports (make start sets the collab relay) win over .env.
      relay="${COLLAB_RELAY_EMBEDDED-}"
      insecure="${HOCUSPOCUS_ALLOW_INSECURE-}"
      migrations="${RUN_MIGRATIONS-}"
      seed="${RUN_CONTENT_SEED-}"
      ext_catalog="${PAD_EXTENSION_CATALOG-}"
      set -a
      [ -f .env ] && . ./.env
      set +a
      if [ -n "$relay" ]; then export COLLAB_RELAY_EMBEDDED="$relay"; fi
      if [ -n "$insecure" ]; then export HOCUSPOCUS_ALLOW_INSECURE="$insecure"; fi
      if [ -n "$migrations" ]; then export RUN_MIGRATIONS="$migrations"; fi
      if [ -n "$seed" ]; then export RUN_CONTENT_SEED="$seed"; fi
      if [ -n "$ext_catalog" ]; then export PAD_EXTENSION_CATALOG="$ext_catalog"; fi
      mail_off
      export PORT="$2"
      export APP_ENV="${APP_ENV:-development}"
      export AUTHORING_ENABLED="${AUTHORING_ENABLED:-true}"
      if [ -z "${PAD_EXTENSION_CATALOG:-}" ]; then
        if [ -f "$1/backend/packs/catalog.json" ]; then
          export PAD_EXTENSION_CATALOG="$1/backend/packs/catalog.json"
        fi
      fi
      build_tags="ext_study_journal"
      if [ -f "$1/../linear-erp/backend/go.mod" ] && grep -q "github\.com/LinearBits/linear-erp" go.mod; then
        build_tags="erp_embedded $build_tags"
      else
        build_tags="no_erp $build_tags"
      fi
      if [ -f "$1/../linear-job/backend/go.mod" ] && grep -q "github\.com/LinearBits/linear-job" go.mod; then
        build_tags="$build_tags jobs_embedded"
      else
        build_tags="$build_tags no_jobs"
      fi
      exec go run -tags "$build_tags" ./cmd/server
    ' _ "$ROOT" "$PORT" &
  child=$!
}

rotate_log() {
  local max_bytes=$((20 * 1024 * 1024))
  [[ -f "$LOG" ]] || return 0
  local size
  size="$(stat -f%z "$LOG" 2>/dev/null || wc -c <"$LOG" 2>/dev/null || echo 0)"
  if [[ "${size:-0}" -ge "$max_bytes" ]]; then
    mv -f "$LOG" "${LOG}.1" 2>/dev/null || cp "$LOG" "${LOG}.1" && : >"$LOG"
  fi
}

run_loop() {
  if [[ -z "${PAD_API_SUPERVISE_COMMAND:-}" ]]; then
    python3 "$ROOT/backend/scripts/prepare-zen-native.py" || return 1
  fi
  rotate_log
  exec >>"$LOG" 2>&1
  echo "$$" >"$PIDFILE"
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) pad api supervisor $$ started"
  child=0
  trap 'touch "$STOPFILE"; if [[ "$child" != 0 ]]; then kill -TERM -"$child" 2>/dev/null || kill -TERM "$child" 2>/dev/null || true; wait "$child" 2>/dev/null || true; fi; exit 0' INT TERM
  trap 'rm -f "$PIDFILE"' EXIT
  local backoff=1
  while [[ ! -f "$STOPFILE" ]]; do
    local started status elapsed
    started="$(date +%s)"
    start_child
    status=0
    wait "$child" || status=$?
    if [[ -f "$STOPFILE" ]]; then
      break
    fi
    elapsed="$(( $(date +%s) - started ))"
    if [[ "$elapsed" -gt 30 ]]; then
      backoff=1
    fi
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) pad api exited ${status}; restarting in ${backoff}s"
    sleep "$backoff"
    if [[ "$backoff" -lt 30 ]]; then
      backoff="$((backoff * 2))"
    fi
  done
}

api_config_status() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 2 "http://127.0.0.1:${PORT}/api/config/site" 2>/dev/null || echo "000"
}

warn_if_api_unmounted() {
  local status
  status="$(api_config_status)"
  if [[ "$status" != "200" ]]; then
    printf 'WARNING: /healthz is up, but GET http://127.0.0.1:%s/api/config/site returned HTTP %s.\n' "$PORT" "$status" >&2
    printf '  /api/* routes are not mounted (is DATABASE_URL set in backend/.env?).\n' >&2
    printf '  Fail-closed pages such as /jobs will show unavailable until /api/config/site returns 200.\n' >&2
  fi
}

start_supervisor() {
  if supervisor_alive && health_ok; then
    printf 'Pad API already up → http://localhost:%s\n' "$PORT"
    printf 'Log: %s\nStop: make backend-stop\n' "$LOG"
    warn_if_api_unmounted
    exit 0
  fi
  if supervisor_alive; then
    printf 'Pad API supervisor is up but not healthy yet; waiting…\n'
    if wait_health; then
      printf 'Pad API → http://localhost:%s\n' "$PORT"
      printf 'Log: %s\nStop: make backend-stop\n' "$LOG"
      warn_if_api_unmounted
      exit 0
    fi
  fi
  stop_supervisor
  rm -f "$STOPFILE"
  # New session, so closing this terminal does not deliver SIGHUP/SIGTERM here.
  perl -MPOSIX -e 'fork() and exit 0; POSIX::setsid(); fork() and exit 0; exec @ARGV or die $!' -- /bin/bash "$0" run
  if wait_health; then
    if [[ -z "${PAD_API_SUPERVISE_COMMAND:-}" && -x "$ROOT/scripts/seed-owner-erp.sh" ]]; then
      "$ROOT/scripts/seed-owner-erp.sh" || true
    fi
    printf 'Pad API → http://localhost:%s  (keeps running)\n' "$PORT"
    printf 'Log: %s\nStop: make backend-stop\n' "$LOG"
    warn_if_api_unmounted
    exit 0
  fi
  printf 'Pad API did not become healthy. Last log lines:\n' >&2
  tail -n 40 "$LOG" >&2 || true
  exit 1
}

case "${1:-start}" in
  start) start_supervisor ;;
  stop)
    stop_supervisor
    rm -f "$STOPFILE"
    ;;
  run) run_loop ;;
  *)
    printf 'usage: %s start|stop|run\n' "$0" >&2
    exit 2
    ;;
esac
