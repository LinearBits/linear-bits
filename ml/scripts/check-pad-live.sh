#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

# Do not inherit database, deployment, model-provider or proxy settings.
exec env -i PATH="$PATH" HOME="$HOME" TMPDIR="${TMPDIR:-/tmp}" \
  LANG="${LANG:-C.UTF-8}" LINEAR_TEST_POSTGRES_BIN="${LINEAR_TEST_POSTGRES_BIN:-}" \
  UV_OFFLINE="${UV_OFFLINE:-false}" GOPROXY="${GOPROXY:-https://proxy.golang.org,direct}" bash <<'BASH'
set -euo pipefail
umask 077
source scripts/db/test-postgres.sh
test_postgres_select
if [[ -z "$test_postgres_bin" ]]; then
  echo 'This smoke test requires native PostgreSQL 18. Set LINEAR_TEST_POSTGRES_BIN.' >&2
  exit 1
fi

state="$(mktemp -d "$TMPDIR/linearbits-pad-live.XXXXXXXX")"
state="$(cd "$state" && pwd -P)"
gateway_pid=''
cleanup() {
  if [[ -n "$gateway_pid" ]]; then
    kill "$gateway_pid" 2>/dev/null || true
    wait "$gateway_pid" 2>/dev/null || true
  fi
  test_postgres_stop_native && rm -rf -- "$state"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

export UV_PROJECT_ENVIRONMENT="$state/venv" PYTHONDONTWRITEBYTECODE=1
uv sync --quiet --project ml --locked --package linearml-gateway --extra news --no-dev
python="$UV_PROJECT_ENVIRONMENT/bin/python"
export PGUSER=ml_smoke PGDATABASE=ml_smoke PGHOST=127.0.0.1 PGSSLMODE=disable
PGPASSWORD="$(openssl rand -hex 24)"
export PGPASSWORD
test_postgres_start_native "$state" "$PGUSER" "$PGPASSWORD" "$PGDATABASE"
export PGPORT="$test_postgres_port"
export DATABASE_URL="postgres://$PGUSER@$PGHOST:$PGPORT/$PGDATABASE?sslmode=disable"
if [[ "$(psql -XAtqc "SELECT current_database(), current_setting('data_directory')")" != "$PGDATABASE|$test_postgres_data" ]]; then
  echo 'Refusing to seed an unexpected database.' >&2
  exit 1
fi
export APP_ENV=development PLATFORM_ADMIN_EMAIL=ml-smoke@localhost.example PLATFORM_ADMIN_DOMAIN=localhost.example
SEED_CONTENT=1 ./scripts/migrate-db.sh >"$state/migration.log" || { tail -20 "$state/migration.log" >&2; exit 1; }

# Fresh catalogs have no embeddings. Use the local News hash model on real seeded titles.
"$python" - <<'PY'
import json
import subprocess

from linearml_news.embed import hash_embedder

psql = ["psql", "-XAtq", "-v", "ON_ERROR_STOP=1"]
query = """
SELECT json_agg(catalog) FROM (
  SELECT id, title FROM public.items
  WHERE published_at IS NOT NULL AND archived_at IS NULL AND title <> ''
  ORDER BY id LIMIT 8
) AS catalog
"""
items = json.loads(subprocess.check_output([*psql, "-c", query])) or []
if len(items) < 2:
    raise SystemExit("The public content seed needs at least two published items.")
vectors = hash_embedder()([item["title"] for item in items])
rows = [{"id": item["id"], "vector": v.tolist()} for item, v in zip(items, vectors, strict=True)]
subprocess.run(
    [*psql, "-v", "rows=" + json.dumps(rows)],
    input="""
    UPDATE public.items AS i
    SET embedding = x.vector, embedding_model = 'smoke:news-hash', embedding_dimensions = cardinality(x.vector)
    FROM jsonb_to_recordset(:'rows'::jsonb) AS x(id text, vector double precision[])
    WHERE i.id = x.id;
    """,
    text=True,
    check=True,
)
PY

export HOST=127.0.0.1 LINEAR_ML_GATEWAY_SERVICES=pad LINEAR_ML_ENVIRONMENT=development
PORT="$("$python" -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
LINEAR_ML_API_KEY="$(openssl rand -hex 32)"
export PORT LINEAR_ML_API_KEY LINEAR_ML_GATEWAY_URL="http://$HOST:$PORT"
(
  cd "$state"
  unset DATABASE_URL PGUSER PGDATABASE PGHOST PGPORT PGPASSWORD
  exec "$UV_PROJECT_ENVIRONMENT/bin/linear-ml-gateway"
) >"$state/gateway.log" 2>&1 &
gateway_pid=$!
for _ in {1..120}; do
  kill -0 "$gateway_pid" 2>/dev/null || break
  if curl --silent --fail --max-time 1 "$LINEAR_ML_GATEWAY_URL/readyz" >/dev/null; then
    LINEAR_ML_PAD_LIVE=1 GOWORK=off go -C backend test -count=1 -v \
      -tags 'no_erp no_jobs ext_study_journal' ./internal/domains/learning/learning \
      -run '^TestLive(PadSkillExtraction|SimilarItems)$' | tee "$state/tests.log"
    for test_name in TestLivePadSkillExtraction TestLiveSimilarItems; do
      grep -q "^--- PASS: $test_name " "$state/tests.log" || {
        echo "Expected $test_name to run without skipping." >&2
        exit 1
      }
    done
    exit 0
  fi
  sleep 0.25
done
tail -20 "$state/gateway.log" >&2
exit 1
BASH
