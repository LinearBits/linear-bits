#!/usr/bin/env bash
# The database restore-point gate for ../linear-private/linear-bits/scripts/ship.sh. Source it; it only defines functions.
#
# The backend applies pending migrations when it boots, so a backend
# deploy that ships a migration or seed change must take a verified pg_dump
# first.
#
# The caller sets, before calling anything here:
#   ROOT                  repository root
#   PROJECT, DEPLOY_ENV   Railway project and environment
#   APP_SERVICE           Railway app service name
#   DATABASE_SERVICE      Railway Postgres service name
#   APP_SERVICE           Railway app service name
#   DATABASE_GATE_SOURCE  "commit"   - the release is `git archive $pad_sha`
#                         "worktree" - the release is the working tree on disk
#   pad_sha               commit being shipped (HEAD for a working-tree ship)
#   database_base_sha     previously deployed commit, or "" when unknown
#   DATABASE_GATE_RERUN   the command to print when a restore point is missing
#
# run_pre_deploy_database_gate sets DATABASE_GATE_OUTCOME to "snapshot" or
# "unchanged".
#
# Environment: BACKUP_DATABASE_URL, BACKUP_DATABASE_RAILWAY_SSH, DEPLOY_DATABASE_BASE_REF,
# PRE_DEPLOY_SNAPSHOT_DIR (SKIP_PRE_DEPLOY_SNAPSHOT is refused). See docs/DATABASE.md.

resolve_database_base_sha() {
  if [[ -n "${DEPLOY_DATABASE_BASE_REF:-}" ]] && \
    git -C "$ROOT" rev-parse --verify "${DEPLOY_DATABASE_BASE_REF}^{commit}" >/dev/null 2>&1; then
    git -C "$ROOT" rev-parse --verify "${DEPLOY_DATABASE_BASE_REF}^{commit}"
  fi
}

verify_database_tree() (
  set -euo pipefail
  local tree_root staged_backend_root
  if [[ "${DATABASE_GATE_SOURCE:-commit}" == "worktree" ]]; then
    if ! LINEAR_BACKEND_ROOT="${DATABASE_GATE_STAGED_ROOT:-$ROOT}/backend" \
      DATABASE_GATE_STAGED_ROOT="${DATABASE_GATE_STAGED_ROOT:-}" "$ROOT/scripts/check-migrations.sh" >/dev/null; then
      echo "ERROR: refusing a $DEPLOY_ENV backend deploy with invalid migrations or missing seeds." >&2
      return 1
    fi
    return 0
  fi
  tree_root="$(mktemp -d "${TMPDIR:-/tmp}/deploy-db-tree.XXXXXX")"
  trap 'rm -rf "$tree_root"' EXIT
  git -C "$ROOT" archive --format=tar "$pad_sha" -- scripts/check-migrations.sh backend/db |
    tar -xf - -C "$tree_root"
  staged_backend_root="$tree_root/backend"
  if ! LINEAR_BACKEND_ROOT="$staged_backend_root" \
    "$tree_root/scripts/check-migrations.sh" >/dev/null; then
    echo "ERROR: refusing a $DEPLOY_ENV backend deploy with invalid migrations or missing seeds ($pad_sha)." >&2
    return 1
  fi
)

staged_database_inputs_unchanged() (
  local base="$1" staged="$2" index_dir untracked
  shift 2
  index_dir="$(mktemp -d "${TMPDIR:-/tmp}/staged-db-index.XXXXXXXX")" || return 1
  trap 'rm -rf -- "$index_dir"' EXIT
  # Compare the upload to the deployed tree independently of the developer's index.
  export GIT_INDEX_FILE="$index_dir/index"
  local git=(git --no-replace-objects -C "$ROOT" --work-tree="$staged")
  "${git[@]}" read-tree "$base" || return 1
  untracked="$("${git[@]}" ls-files --others -- "$@")" || return 1
  [[ -z "$untracked" ]] && "${git[@]}" diff --quiet -- "$@"
)

database_changes_pending() {
  local base="$database_base_sha"
  local paths=(
    backend/db/migrations/ backend/db/seeds/ ':(glob)backend/db/*.go'
    backend/packs/catalog.json extensions/study-journal/backend/migrations/
    backend/shared/migrate/ backend/shared/erpcontract/runtime.go backend/cmd/migrate/
    backend/internal/platform/database/db.go backend/internal/platform/database/migrate.go
    backend/internal/platform/database/runtime_grants.go backend/internal/platform/database/seed.go
    backend/internal/platform/config/sections.go backend/cmd/server/main.go backend/cmd/server/migrate_only.go
    backend/internal/app/ext_study_journal_embedded.go backend/internal/app/subsystem_erp_embedded.go
    backend/internal/app/subsystem_jobs_embedded.go
    ':(exclude,glob)**/*_test.go'
  )
  local sql_tree
  for sql_tree in backend/db/migrations backend/db/seeds extensions/study-journal/backend/migrations; do
    paths+=(":(exclude,glob)$sql_tree/**/*.md" ":(exclude,glob)$sql_tree/**/.DS_Store")
  done
  local layout=(Dockerfile .dockerignore .gitattributes .github/workflows/release-image.yml
    scripts/stage-release-dependencies.mjs scripts/lib/app-context.json scripts/lib/app-context.sh
    scripts/portable/release-pins.mjs)
  local manifest=.github/workspace-revisions.json untracked staged="" private_root=""
  local git=(git --no-replace-objects -C "$ROOT") revisions=("$base" "$pad_sha")
  if [[ "${DATABASE_GATE_SOURCE:-commit}" == worktree ]]; then
    revisions=("$base")
    staged="${DATABASE_GATE_STAGED_ROOT:-}"
    "${git[@]}" diff --quiet "$pad_sha" -- "$manifest" || return 0
  fi

  untracked="$("${git[@]}" ls-files --others -- "${paths[@]}")" || return 0
  if [[ -n "$untracked" ]]; then
    echo "    (untracked migration or seed — assuming the database may change)" >&2
    return 0
  fi
  if [[ -n "$base" ]]; then
    if [[ "${DATABASE_GATE_SOURCE:-commit}" == worktree ]]; then
      untracked="$("${git[@]}" ls-files --others -- "${layout[@]}")" || return 0
      [[ -z "$untracked" ]] || return 0
    fi
    "${git[@]}" diff --quiet "${revisions[@]}" -- "${paths[@]}" "${layout[@]}" || return 0
    if [[ -n "$staged" ]]; then
      staged_database_inputs_unchanged "$base" "$staged" "${paths[@]}" Dockerfile || return 0
    elif "${git[@]}" diff --quiet "$base" "$pad_sha" -- "$manifest"; then
      return 1
    else
      [[ "$?" == 1 ]] || return 0
    fi
    if [[ -n "${PRIVATE_BITS_ROOT:-}" && "$PRIVATE_BITS_ROOT" != "$ROOT" ]]; then
      private_root="$PRIVATE_BITS_ROOT/.."
    fi
    if ! node "$ROOT/scripts/release/workspace-database-inputs.mjs" "$ROOT" "$base" "$pad_sha" "$staged" "$private_root"; then
      echo "    (workspace database inputs changed or could not be verified)" >&2
      return 0
    fi
    return 1
  fi
  echo "    (no DEPLOY_DATABASE_BASE_REF — assuming the database may change)" >&2
  return 0
}

validate_backup_database_target() (
  set +x
  local proxy_config
  if ! proxy_config="$(env -u BACKUP_DATABASE_URL -u DATABASE_URL -u PGPASSWORD \
    railway tcp-proxy list \
    --project "$PROJECT" \
    --environment "$DEPLOY_ENV" \
    --service "$DATABASE_SERVICE" \
    --json 2>/dev/null)"; then
    echo "ERROR: could not read the target Postgres public TCP proxy from Railway." >&2
    return 1
  fi

  if ! RAILWAY_TCP_PROXY_JSON="$proxy_config" python3 - "$PROJECT" "$DEPLOY_ENV" "$APP_SERVICE" <<'PY'
import json
import os
import re
import subprocess
import sys
from urllib.parse import parse_qsl, unquote, urlsplit


def fail(message):
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(1)


try:
    source = urlsplit(os.environ.get("BACKUP_DATABASE_URL", ""))
    source_port = source.port or 5432
except (TypeError, ValueError):
    fail("BACKUP_DATABASE_URL must be a valid PostgreSQL URL.")

if source.scheme not in {"postgres", "postgresql"} or not source.hostname:
    fail("BACKUP_DATABASE_URL must be a valid PostgreSQL URL.")

try:
    payload = json.loads(os.environ.get("RAILWAY_TCP_PROXY_JSON", ""))
except (TypeError, ValueError):
    fail("Railway returned unreadable Postgres TCP proxy metadata.")

proxies = payload.get("proxies", []) if isinstance(payload, dict) else payload
if not isinstance(proxies, list):
    fail("Railway returned unreadable Postgres TCP proxy metadata.")

active_postgres_proxies = []
for proxy in proxies:
    if not isinstance(proxy, dict):
        continue
    try:
        proxy_port = int(proxy.get("proxyPort"))
        application_port = int(proxy.get("applicationPort"))
    except (TypeError, ValueError):
        continue
    if (
        application_port == 5432
        and str(proxy.get("syncStatus", "")).upper() == "ACTIVE"
        and isinstance(proxy.get("domain"), str)
    ):
        active_postgres_proxies.append((proxy["domain"].lower(), proxy_port))

if not active_postgres_proxies:
    fail(
        "the selected Railway Postgres service has no active public TCP proxy; "
        "set BACKUP_DATABASE_RAILWAY_SSH=1."
    )

source_endpoint = (source.hostname.lower(), source_port)
if source_endpoint not in active_postgres_proxies:
    fail(
        "BACKUP_DATABASE_URL does not match the selected Railway Postgres "
        "public TCP proxy host and port."
    )

source_path = source.path[1:] if source.path.startswith("/") else source.path
try:
    if re.search(r"%(?![0-9a-fA-F]{2})", source_path):
        raise ValueError
    source_database = unquote(source_path, errors="strict")
except ValueError:
    fail("BACKUP_DATABASE_URL has an invalid percent-encoded database path.")
if not source_database or source_database.strip(" \t\r\n\v\f") != source_database:
    fail("BACKUP_DATABASE_URL must name a database without surrounding whitespace.")

project, environment, app_service = sys.argv[1:]
railway_env = {
    key: value
    for key, value in os.environ.items()
    if key not in {"BACKUP_DATABASE_URL", "DATABASE_URL", "PGPASSWORD", "RAILWAY_TCP_PROXY_JSON"}
}
try:
    result = subprocess.run(
        [
            "railway", "variables", "list", "--project", project,
            "--environment", environment, "--service", app_service, "--json",
        ],
        check=True,
        capture_output=True,
        text=True,
        env=railway_env,
        timeout=30,
    )
    variables = json.loads(result.stdout)
except (OSError, subprocess.SubprocessError, ValueError):
    fail("could not read the selected Railway app's DATABASE_URL.")

app_url = variables.get("DATABASE_URL") if isinstance(variables, dict) else None
try:
    if not isinstance(app_url, str) or "${{" in app_url:
        raise ValueError
    target = urlsplit(app_url)
    if ";" in target.query or re.search(r"%(?![0-9a-fA-F]{2})", target.path + target.query):
        raise ValueError
    query_databases = [
        value for key, value in parse_qsl(target.query, keep_blank_values=True, errors="strict")
        if key in {"database", "dbname"}
    ]
    if target.scheme not in {"postgres", "postgresql"} or not target.hostname or len(query_databases) > 1:
        raise ValueError
    # pgx trims leading slashes from Go's already percent-decoded URL path.
    target_database = query_databases[0] if query_databases else unquote(target.path, errors="strict").lstrip("/")
    if not target_database:
        raise ValueError
except ValueError:
    fail("the selected Railway app's DATABASE_URL must resolve to a PostgreSQL URL with an explicit database name.")

if source_database != target_database:
    fail("BACKUP_DATABASE_URL names a different database from the selected Railway app's DATABASE_URL. Use the app's database path with the selected Postgres public proxy.")
PY
  then
    return 1
  fi
)

take_pre_deploy_snapshot() (
  set +x
  set -euo pipefail
  umask 077
  local snapshot_mode="${1:-public}"

  # EXIT traps outlive function-local variables; the surrounding subshell owns these.
  snapshot_dir=""
  snapshot_file=""
  connection_dir=""
  snapshot_verified=false
  verification=""
  snapshot_dir="${PRE_DEPLOY_SNAPSHOT_DIR:-$ROOT/.local/db-snapshots}"
  if [[ -L "$snapshot_dir" ]]; then
    echo "ERROR: refusing a symlinked pre-deploy snapshot directory." >&2
    exit 1
  fi
  mkdir -p -- "$snapshot_dir"
  chmod 0700 "$snapshot_dir"
  snapshot_file="$snapshot_dir/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ)-$$-${RANDOM}.dump"
  ( set -o noclobber; : > "$snapshot_file" ) || {
    echo "ERROR: could not reserve a unique pre-deploy snapshot file." >&2
    exit 1
  }
  chmod 0600 "$snapshot_file"

  cleanup_snapshot_attempt() {
    local cleanup_status=0
    if [[ -n "$connection_dir" ]]; then
      if rm -rf -- "$connection_dir"; then
        connection_dir=""
      else
        echo "ERROR: failed to remove the temporary snapshot credential directory." >&2
        cleanup_status=1
      fi
    fi
    if [[ "$snapshot_verified" != true ]]; then
      if ! rm -f -- "$snapshot_file"; then
        echo "ERROR: failed to remove the unverified pre-deploy snapshot." >&2
        cleanup_status=1
      fi
    fi
    return "$cleanup_status"
  }
  cleanup_snapshot_on_exit() {
    local status=$?
    trap - EXIT INT TERM
    if ! cleanup_snapshot_attempt && (( status == 0 )); then
      status=1
    fi
    exit "$status"
  }
  trap cleanup_snapshot_on_exit EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  command -v python3 >/dev/null 2>&1 || {
    echo "ERROR: python3 is required to prepare the temporary libpq service." >&2
    exit 1
  }

  connection_dir="$(mktemp -d "${TMPDIR:-/tmp}/linear-pad-snapshot.XXXXXXXX")"
  chmod 0700 "$connection_dir"

  # libpq lets ambient PG* variables override a service file. Clear every
  # exported PG* value before installing the three generated connection knobs.
  while IFS= read -r variable_name; do
    [[ "$variable_name" == PG* ]] && unset "$variable_name"
  done < <(compgen -e)
  PGSERVICEFILE="$connection_dir/pg_service.conf"
  PGPASSFILE="$connection_dir/pgpass"
  PGSERVICE="linear_pad_backup"
  export BACKUP_DATABASE_URL PGSERVICEFILE PGPASSFILE PGSERVICE

  if ! SNAPSHOT_CONNECTION_MODE="$snapshot_mode" python3 - "${2:-}" <<'PY'
import json
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit


def fail(message):
    print(f"ERROR: {message}", file=sys.stderr)
    raise SystemExit(1)


try:
    source = urlsplit(os.environ.get("BACKUP_DATABASE_URL", ""))
    port = source.port or 5432
except (TypeError, ValueError):
    fail("BACKUP_DATABASE_URL must be a valid PostgreSQL URL.")

if source.scheme not in {"postgres", "postgresql"} or not source.hostname:
    fail("BACKUP_DATABASE_URL must be a valid PostgreSQL URL.")
host = source.hostname
private_tunnel = os.environ["SNAPSHOT_CONNECTION_MODE"] == "railway-ssh"
if private_tunnel and (host != "127.0.0.1" or source.port is None):
    fail("The private database snapshot requires the scoped Railway loopback tunnel.")
if host.lower() == "railway.internal" or host.lower().endswith(".railway.internal"):
    fail(
        "BACKUP_DATABASE_URL uses Railway's private host, which is not reachable locally; "
        "set BACKUP_DATABASE_RAILWAY_SSH=1 or use the Postgres public TCP proxy."
    )
if source.fragment:
    fail("BACKUP_DATABASE_URL must not contain a fragment.")

user = unquote(source.username or "")
password = unquote(source.password or "")
database = unquote(source.path[1:] if source.path.startswith("/") else source.path)
if not user or not password or not database:
    fail("BACKUP_DATABASE_URL must include a database, user, and password.")

query = parse_qsl(source.query, keep_blank_values=True)
denied_query_keys = {
    "dbname", "host", "hostaddr", "passfile", "password", "port", "service",
    "servicefile", "user",
}
seen = set()
for key, value in query:
    if not re.fullmatch(r"[a-z_][a-z0-9_]*", key) or key in denied_query_keys or key in seen:
        fail("BACKUP_DATABASE_URL contains an unsupported connection option.")
    seen.add(key)

values = [host, user, password, database, *(value for _, value in query)]
if any(any(ord(character) < 32 for character in value) for value in values):
    fail("BACKUP_DATABASE_URL contains an invalid control character.")

service_lines = [
    "[linear_pad_backup]",
    f"host={host}",
    f"port={port}",
    f"user={user}",
    f"dbname={database}",
]
service_lines.extend(f"{key}={value}" for key, value in query)

def pgpass_escape(value):
    return value.replace("\\", "\\\\").replace(":", "\\:")


service_file = Path(os.environ["PGSERVICEFILE"])
password_file = Path(os.environ["PGPASSFILE"])
service_file.write_text("\n".join(service_lines) + "\n", encoding="utf-8")
password_file.write_text(
    ":".join(
        [pgpass_escape(host), str(port), "*", pgpass_escape(user), pgpass_escape(password)]
    ) + "\n",
    encoding="utf-8",
)
os.chmod(service_file, 0o600)
os.chmod(password_file, 0o600)

if private_tunnel:
    env = {k: v for k, v in os.environ.items() if k not in {
        "BACKUP_DATABASE_URL", "DATABASE_URL", "PGPASSWORD",
    }}
    try:
        identity = subprocess.run(
            [
                "psql", "--no-psqlrc", "--tuples-only", "--no-align", "--set=ON_ERROR_STOP=1",
                "--command",
                "select json_build_array(current_database(), current_user,"
                " d.datdba = r.oid or r.rolsuper, r.rolcreatedb or r.rolsuper, d.oid::text)"
                " from pg_catalog.pg_database d join pg_catalog.pg_roles r on r.rolname = current_user"
                " where d.datname = current_database()",
            ],
            env=env, stdin=subprocess.DEVNULL, capture_output=True, check=True, timeout=30,
        )
        actual = json.loads(identity.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        fail("Could not verify the application database owner through the Railway tunnel.")
    if (not isinstance(actual, list) or len(actual) != 5 or actual[:4] != [database, user, True, True]
            or not re.fullmatch(r"[0-9]+", str(actual[4]))):
        fail("The Railway tunnel must reach the app's database owner with scratch restore permission.")
    # Only identifiers cross SSH. The server supplies its own credential.
    raw_excludes = os.environ.get("BACKUP_DATABASE_EXCLUDE_TABLE_DATA", "")
    exclude_flags = []
    for entry in raw_excludes.split(","):
        pattern = entry.strip()
        if not pattern:
            continue
        if not re.fullmatch(r"[A-Za-z0-9_.*]+", pattern):
            fail("BACKUP_DATABASE_EXCLUDE_TABLE_DATA contains an invalid table pattern.")
        exclude_flags.append(f"--exclude-table-data={pattern}")
    exclude_arg_str = (" " + " ".join(shlex.quote(flag) for flag in exclude_flags)) if exclude_flags else ""
    remote_port = int(sys.argv[1])
    service_file.with_name("dump.sh").write_text(f"""set -eu
test "${{POSTGRES_USER:-${{PGUSER:-}}}}" = {shlex.quote(user)}
export PGUSER={shlex.quote(user)} PGDATABASE={shlex.quote(database)}
export PGHOST=127.0.0.1 PGPORT={remote_port} PGCONNECT_TIMEOUT=10
export PGPASSWORD="${{POSTGRES_PASSWORD:-${{PGPASSWORD:-}}}}"
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
case "$(pg_dump --version)" in
  'pg_dump (PostgreSQL) 18.'*) ;;
  *) exit 1 ;;
esac
oid=$(psql -XAtw -v ON_ERROR_STOP=1 -c 'SELECT oid FROM pg_database WHERE datname=current_database()')
test "$oid" = {actual[4]}
exec pg_dump --no-password --format=custom --no-owner --no-acl --compress=6{exclude_arg_str}
""")
PY
  then
    exit 1
  fi
  chmod 0600 "$PGSERVICEFILE" "$PGPASSFILE"

  # From here on, PostgreSQL children receive service paths only, never the URL.
  unset BACKUP_DATABASE_URL DATABASE_URL PGPASSWORD

  command -v pg_dump >/dev/null 2>&1 || {
    echo "ERROR: pg_dump (PostgreSQL 18) is required." >&2
    exit 1
  }
  local pg_dump_version pg_dump_major
  pg_dump_version="$(pg_dump --version 2>/dev/null || true)"
  pg_dump_major="$(printf '%s' "$pg_dump_version" | sed -E 's/.*PostgreSQL\) ([0-9]+).*/\1/')"
  if [[ "$pg_dump_major" != "18" ]]; then
    echo "ERROR: pg_dump must be PostgreSQL 18; received ${pg_dump_version:-unknown}." >&2
    exit 1
  fi

  local -a public_exclude_args=()
  if [[ -n "${BACKUP_DATABASE_EXCLUDE_TABLE_DATA:-}" ]]; then
    local -a raw_patterns=()
    local raw_pattern pattern
    IFS=',' read -r -a raw_patterns <<< "$BACKUP_DATABASE_EXCLUDE_TABLE_DATA"
    for raw_pattern in ${raw_patterns[@]+"${raw_patterns[@]}"}; do
      pattern="${raw_pattern#"${raw_pattern%%[![:space:]]*}"}"
      pattern="${pattern%"${pattern##*[![:space:]]}"}"
      [[ -n "$pattern" ]] || continue
      if [[ ! "$pattern" =~ ^[A-Za-z0-9_.*]+$ ]]; then
        echo "ERROR: BACKUP_DATABASE_EXCLUDE_TABLE_DATA contains an invalid table pattern." >&2
        exit 1
      fi
      public_exclude_args+=("--exclude-table-data=$pattern")
    done
  fi

  "$ROOT/scripts/verify-pg18-snapshot.sh" --check-client || exit 1
  echo "==> Pre-deploy snapshot -> $snapshot_file"
  if [[ "$snapshot_mode" == railway-ssh ]]; then
    # A local pg_dump would pull uncompressed COPY rows through the tunnel.
    if ! railway ssh "${@:3}" -- sh -s < "$connection_dir/dump.sh" > "$snapshot_file" 2>/dev/null ||
       [[ "$(head -c 5 "$snapshot_file")" != PGDMP ]]; then
      echo "ERROR: server-side PostgreSQL 18 dump failed. Check SSH access, the server role and database identity." >&2
      exit 1
    fi
  elif ! pg_dump --format=custom --no-owner --no-acl --compress=9 ${public_exclude_args[@]+"${public_exclude_args[@]}"} --file "$snapshot_file"; then
    echo "ERROR: snapshot failed — refusing to ship migrations with no restore point." >&2
    exit 1
  fi
  chmod 0600 "$snapshot_file"
  if ! verification="$("$ROOT/scripts/verify-pg18-snapshot.sh" "$snapshot_file")"; then
    echo "ERROR: snapshot restore verification failed — refusing to upload." >&2
    exit 1
  fi

  local age_recipient="${PRE_DEPLOY_SNAPSHOT_AGE_RECIPIENT:-${BACKUP_AGE_RECIPIENT:-}}"
  if [[ -n "$age_recipient" ]]; then
    if command -v age >/dev/null 2>&1; then
      local encrypted_file="${snapshot_file}.age"
      if age -r "$age_recipient" -o "$encrypted_file" "$snapshot_file"; then
        chmod 0600 "$encrypted_file"
        rm -f -- "$snapshot_file"
        snapshot_file="$encrypted_file"
      else
        rm -f -- "$encrypted_file"
        echo "ERROR: failed to encrypt local pre-deploy snapshot with age." >&2
        exit 1
      fi
    else
      echo "WARN: PRE_DEPLOY_SNAPSHOT_AGE_RECIPIENT/BACKUP_AGE_RECIPIENT is set but 'age' is not installed; keeping 0600 plaintext dump." >&2
    fi
  fi
  snapshot_verified=true
  if ! cleanup_snapshot_attempt; then
    exit 1
  fi
  trap - EXIT INT TERM
  echo "    snapshot ok ($(du -h "$snapshot_file" | cut -f1)); $verification"
  echo "    restore: docs/RUNBOOK-DB-RESTORE.md"
)

# Each modular schema needs its own approval ceiling. Flat trees have one.
# Within a module, baseline NNN_ migrations apply before timestamped files.
working_migration_files() (
  set -o pipefail
  cd -- "$1" || return 1
  find . -mindepth 1 -maxdepth 2 -type f -name '*.sql' | sed 's#^./##'
)

release_migration_files() (
  set -o pipefail
  local repo revision sibling tree="$ROOT" staged=""
  if [[ "${DATABASE_GATE_SOURCE:-commit}" == worktree ]]; then
    staged="${DATABASE_GATE_STAGED_ROOT:-}"
    tree="${staged:-$ROOT}"
    working_migration_files "$tree/backend/db/migrations" || return 1
    if [[ -d "$tree/extensions/study-journal/backend/migrations" ]]; then
      working_migration_files "$tree/extensions/study-journal/backend/migrations" || return 1
    fi
  else
    git --no-replace-objects -C "$ROOT" ls-tree -r --name-only "$pad_sha" -- backend/db/migrations/ |
      sed -n 's#^backend/db/migrations/\(.*\.sql\)$#\1#p' || return 1
    git --no-replace-objects -C "$ROOT" ls-tree -r --name-only "$pad_sha" -- extensions/study-journal/backend/migrations/ |
      sed -n 's#^extensions/study-journal/backend/migrations/\(.*\.sql\)$#\1#p' || return 1
  fi
  for repo in linear-erp linear-job; do
    if [[ -n "$staged" ]]; then
      sibling="$staged/.release-deps/$repo/backend"
      [[ -d "$sibling" ]] || { echo "ERROR: missing staged $repo backend." >&2; return 1; }
      if [[ -d "$sibling/db/migrations" ]]; then
        working_migration_files "$sibling/db/migrations" || return 1
      fi
    else
      revision="$(node "$ROOT/scripts/portable/release-pins.mjs" "$ROOT" "$pad_sha" "$repo")" || return 1
      [[ "$revision" =~ ^[a-f0-9]{40}$ ]] || return 1
      sibling="$ROOT/../$repo"
      [[ -d "$sibling" ]] || sibling="$sibling-oss"
      # A clean image-only client can lack the sibling Git repositories.
      git --no-replace-objects -C "$sibling" cat-file -e "${revision}^{commit}" 2>/dev/null || return 3
      git --no-replace-objects -C "$sibling" ls-tree -r --name-only "${revision}^{commit}" -- backend/db/migrations/ |
        sed -n 's#^backend/db/migrations/\(.*\.sql\)$#\1#p' || return 1
    fi
  done
)

release_migration_ceilings() (
  set -o pipefail
  local ceilings files status
  if files="$(release_migration_files)"; then
    :
  else
    status=$?
    if [[ "$status" != 3 || "${DATABASE_GATE_SOURCE:-commit}" != commit || "${PREBUILT:-false}" != true ]] ||
       ! declare -F prebuilt_image_migration_files >/dev/null; then
      return "$status"
    fi
    files="$(prebuilt_image_migration_files)" || return 1
  fi
  [[ -n "$files" ]] || { echo "ERROR: empty release migration inventory." >&2; return 1; }
  ceilings="$(LC_ALL=C awk '
    BEGIN {
      split("base identity platform erp billing learn jobs collab video study_journal", modules, " ")
      for (i in modules) rank[modules[i]] = i
    }
    {
      if ($0 !~ /^([a-z_][a-z0-9_]*\/)?[0-9]+_[a-z0-9_]+\.sql$/) exit 1
      sub(/\.sql$/, "", $0)
      n = split($0, parts, "/")
      if (n == 1) {
        module = 0
        file = parts[1]
      } else if (n == 2 && parts[1] in rank) {
        module = rank[parts[1]]
        file = parts[2]
      } else {
        exit 1
      }
      split(file, prefix, "_")
      key = sprintf("%02d:%s", length(prefix[1]), file)
      if (!(module in latest) || key > keys[module]) {
        keys[module] = key
        latest[module] = $0
      }
    }
    END {
      separator = ""
      for (i = 0; i <= length(modules); i++) {
        if (i in latest) {
          printf "%s%s", separator, latest[i]
          separator = ","
        }
      }
    }
  ' <<< "$files")" || return 1
  if [[ -z "$ceilings" ]]; then
    echo "ERROR: could not read the release's embedded migrations (backend/db/migrations)." >&2
    return 1
  fi
  printf '%s\n' "$ceilings"
)

# Prints the service variable that lets a production backend apply this
# release's migrations, or nothing when this run did not earn it. Only a run
# that took a restore point approves: an "unchanged" verdict rests on DEPLOY_DATABASE_BASE_REF being
# right, and the server-side guard is what catches it being wrong.
migration_approval_assignment() {
  case "${DATABASE_GATE_OUTCOME:-}" in
    snapshot)
      local ceilings
      ceilings="$(release_migration_ceilings)" || return 1
      printf 'MIGRATIONS_APPROVED_THROUGH=%s\n' "$ceilings"
      ;;
  esac
}

run_pre_deploy_database_gate() {
  DATABASE_GATE_OUTCOME=""
  verify_database_tree || return 1
  # A schema or seed release always takes its restore point first; the old
  # SKIP_PRE_DEPLOY_SNAPSHOT escape is refused rather than ignored, so a
  # caller still relying on it learns before anything ships.
  if [[ -n "${SKIP_PRE_DEPLOY_SNAPSHOT:-}" ]]; then
    echo "ERROR: SKIP_PRE_DEPLOY_SNAPSHOT is retired: a release with migration or seed changes always" >&2
    echo "       takes a restore point first. Unset it; an unchanged database needs no snapshot." >&2
    exit 1
  elif ! database_changes_pending; then
    echo "==> No migration or seed changes since $DEPLOY_DATABASE_BASE_REF; no snapshot needed."
    DATABASE_GATE_OUTCOME="unchanged"
  elif [[ "${BACKUP_DATABASE_RAILWAY_SSH:-}" == "1" || -n "${BACKUP_DATABASE_URL:-}" ]]; then
    "$ROOT/scripts/verify-pg18-snapshot.sh" --check-jobs || return 1
    release_migration_ceilings >/dev/null || {
      echo "ERROR: cannot resolve migration approval from the release inputs; restore not started." >&2
      return 1
    }
    if [[ "${BACKUP_DATABASE_RAILWAY_SSH:-}" == "1" ]]; then
      python3 "$ROOT/scripts/railway-private-db-snapshot.py" \
        "$ROOT" "$PROJECT" "$DEPLOY_ENV" "$DATABASE_SERVICE" "$APP_SERVICE" || return 1
    else
      validate_backup_database_target || return 1
      take_pre_deploy_snapshot
      [[ "$?" == 0 ]] || return 1
    fi
    DATABASE_GATE_OUTCOME="snapshot"
  else
    echo "ERROR: this release needs a database restore point. Set BACKUP_DATABASE_RAILWAY_SSH=1" >&2
    echo "       or set BACKUP_DATABASE_URL to the target TCP proxy host and port with the app's database name." >&2
    echo "       Take the restore point and deploy in one step (docs/DATABASE.md):" >&2
    echo "         BACKUP_DATABASE_RAILWAY_SSH=1 \\" >&2
    echo "           DEPLOY_DATABASE_BASE_REF=<previously deployed sha> \\" >&2
    echo "           ${DATABASE_GATE_RERUN:-../linear-private/linear-bits/scripts/ship.sh app --env production}" >&2
    exit 1
  fi
}
