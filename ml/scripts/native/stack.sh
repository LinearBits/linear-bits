#!/usr/bin/env bash
# PID-file process manager for the native ML stack (no process-compose required).
#
# Usage:
#   ./scripts/native/stack.sh up mlops|hub|serving|workbench|all
#   ./scripts/native/stack.sh down
#   ./scripts/native/stack.sh status
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
if [[ -f "$ROOT/.env" ]]; then
  set -a
  source "$ROOT/.env"
  set +a
fi
bash "$ROOT/scripts/native/prepare.sh" >/dev/null

RUN_DIR="${ROOT}/.local/run"
LOG_DIR="${ROOT}/.local/logs"
mkdir -p "$RUN_DIR" "$LOG_DIR"

export LINEAR_ML_MLFLOW_TRACKING_URI="${LINEAR_ML_MLFLOW_TRACKING_URI:-http://127.0.0.1:5001}"
export LINEAR_ML_MLFLOW__TRACKING_URI="${LINEAR_ML_MLFLOW__TRACKING_URI:-http://127.0.0.1:5001}"
export PREFECT_HOME="${PREFECT_HOME:-${ROOT}/.local/prefect}"
export PREFECT_API_URL="${PREFECT_API_URL:-http://127.0.0.1:4200/api}"

UV="${UV:-uv}"

_pid_file() { echo "${RUN_DIR}/$1.pid"; }
_log_file() { echo "${LOG_DIR}/$1.log"; }

_is_running() {
  local name="$1" pf pid
  pf="$(_pid_file "$name")"
  [[ -f "$pf" ]] || return 1
  pid="$(cat "$pf")"
  kill -0 "$pid" 2>/dev/null
}

_start() {
  local name="$1"
  shift
  if _is_running "$name"; then
    echo "already running: $name (pid $(cat "$(_pid_file "$name")"))"
    return 0
  fi
  echo "starting $name..."
  # macOS has no setsid(1); nohup + kill of the uv parent is enough in practice
  # because uvicorn/gunicorn workers are children of the recorded PID.
  nohup "$@" >"$(_log_file "$name")" 2>&1 &
  echo $! >"$(_pid_file "$name")"
  echo "  pid $(cat "$(_pid_file "$name")")  log $(_log_file "$name")"
}

_wait_http() {
  local url="$1" label="$2" attempts="${3:-40}"
  local i code
  for i in $(seq 1 "$attempts"); do
    code="$(curl -s -o /dev/null -w '%{http_code}' "$url" 2>/dev/null || true)"
    case "$code" in
      2*|3*)
        echo "  ready: $label ($url -> $code)"
        return 0
        ;;
    esac
    sleep 0.5
  done
  echo "  warn: $label not ready after ${attempts} attempts ($url)" >&2
  echo "        see $(_log_file "$label")" >&2
  return 1
}

_stop_one() {
  local name="$1" pf pid
  pf="$(_pid_file "$name")"
  [[ -f "$pf" ]] || return 0
  pid="$(cat "$pf")"
  if kill -0 "$pid" 2>/dev/null; then
    echo "stopping $name (pid $pid)..."
    # Kill direct children first (gunicorn workers), then the parent (uv).
    pkill -P "$pid" 2>/dev/null || true
    kill "$pid" 2>/dev/null || true
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      kill -0 "$pid" 2>/dev/null || break
      sleep 0.3
    done
    if kill -0 "$pid" 2>/dev/null; then
      pkill -9 -P "$pid" 2>/dev/null || true
      kill -9 "$pid" 2>/dev/null || true
    fi
  fi
  rm -f "$pf"
}

_start_mlflow() {
  _start mlflow "$UV" run --group native-mlops mlflow server \
    --backend-store-uri "sqlite:///${ROOT}/.local/mlflow/mlflow.db" \
    --default-artifact-root "${ROOT}/.local/mlflow/artifacts" \
    --host 127.0.0.1 \
    --port 5001
}

_start_prefect() {
  _start prefect "$UV" run --group native-mlops \
    python -m linearml_core.prefect_server --host 127.0.0.1 --port 4200
}

_start_hub() { _start hub "$UV" run linear-ml-hub; }
_start_pad() { _start pad "$UV" run linear-ml-pad serve; }
_start_news() { _start news "$UV" run linear-ml-news serve; }
_start_voice() {
  _start voice "$UV" run --package linearml-voice python -m uvicorn linearml_voice.main:app \
    --host "${VOICE_ML_HOST:-127.0.0.1}" --port "${VOICE_ML_PORT:-8095}"
}
_start_resume() {
  _start resume "$UV" run --package linearml-resume \
    python -m uvicorn linearml_resume.main:app --host 127.0.0.1 --port 8091
}
_start_jupyter() {
  # Match process-compose: TOKEN assignment must run inside bash -lc, not as uv argv.
  _start jupyter bash -lc '
    TOKEN="${LINEAR_ML_JUPYTER_TOKEN:-}";
    if [ -z "$TOKEN" ]; then TOKEN=$(openssl rand -hex 16); echo "Jupyter token: $TOKEN" >&2; fi;
    exec '"$UV"' run --package linearml-core --extra workbench \
      python -m jupyterlab --notebook-dir notebooks --ip 127.0.0.1 --port 8888 \
      --no-browser --ServerApp.token="$TOKEN"
  '
}
_up_mlops() {
  _start_mlflow
  _start_prefect
  _wait_http "http://127.0.0.1:5001/health" mlflow || true
  _wait_http "http://127.0.0.1:4200/api/health" prefect || true
}
_up_hub() {
  _up_mlops
  _start_hub
  _wait_http "http://127.0.0.1:8088/readyz" hub || true
}
_up_serving() { _start_pad; _start_resume; _start_news; _start_voice; }
_up_workbench() { _up_hub; _start_jupyter; }
_up_all() { _up_workbench; _up_serving; }

_down_all() {
  local name
  for name in erp-ui jupyter voice news resume erp pad hub prefect mlflow; do
    _stop_one "$name"
  done
}

_status() {
  local name pf
  for name in mlflow prefect hub pad erp resume news voice jupyter erp-ui; do
    pf="$(_pid_file "$name")"
    if _is_running "$name"; then
      printf "  %-10s running  pid=%s\n" "$name" "$(cat "$pf")"
    else
      printf "  %-10s stopped\n" "$name"
    fi
  done
}

cmd="${1:-}"
profile="${2:-}"
case "$cmd" in
  up)
    case "$profile" in
      mlops) _up_mlops ;;
      hub) _up_hub ;;
      serving) _up_serving ;;
      workbench) _up_workbench ;;
      all) _up_all ;;
      *)
        echo "usage: $0 up mlops|hub|serving|workbench|all" >&2
        exit 2
        ;;
    esac
    echo
    _status
    ;;
  down)
    _down_all
    ;;
  status)
    _status
    ;;
  *)
    echo "usage: $0 up <profile> | down | status" >&2
    exit 2
    ;;
esac
