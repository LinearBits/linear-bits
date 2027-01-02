#!/usr/bin/env bash
# Postgres backup: pg_dump -Fc | age | S3, prune, heartbeat.
#
# Runs as a Railway cron service (weekly in production; development paused). It is not an
# in-API worker on purpose: the API image is Alpine without pg_dump, and a
# single replica doing a multi-minute dump would starve requests.
#
# Required env (set on the service; never echoed):
#   DATABASE_URL          Railway reference ${{Postgres.DATABASE_URL}}
#   BACKUP_LEGACY_JOBS_DATABASE_URL  optional private URL for the legacy Jobs database
#   BACKUP_S3_BUCKET      bucket name
#   BACKUP_S3_ENDPOINT    S3-compatible endpoint URL (Cloudflare R2, Backblaze, …)
#   BACKUP_AGE_RECIPIENT  age public key; the private key lives in a password manager
#   AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY   read/write on the bucket
# Optional:
#   BACKUP_MODE                    default dump (pg_dump | age | S3); set walg for WAL-G PITR base backup + retain
#   BACKUP_AGE_RECOVERY_RECIPIENT  second age public key for the same archive
#   BACKUP_KEEP_LAST               default 7; prune only after a successful replacement
#   BACKUP_HEARTBEAT_URL           Better Stack heartbeat; <url>/fail is pinged on error
#   BACKUP_PREFIX                  default postgres
#   BACKUP_ARCHIVE_PREFIX          default linear-pad (slug for archive filenames/pruning)
# -E: the ERR trap must also fire for a failure inside a function (aws_s3,
# heartbeat), or that failure exits through set -e without the /fail ping.
set -Eeuo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_S3_BUCKET:?BACKUP_S3_BUCKET is required}"
: "${BACKUP_S3_ENDPOINT:?BACKUP_S3_ENDPOINT is required}"
: "${BACKUP_AGE_RECIPIENT:?BACKUP_AGE_RECIPIENT is required}"
: "${AWS_ACCESS_KEY_ID:?AWS_ACCESS_KEY_ID is required}"
: "${AWS_SECRET_ACCESS_KEY:?AWS_SECRET_ACCESS_KEY is required}"

if [[ ! "$BACKUP_S3_ENDPOINT" =~ ^https://[^[:space:]]+$ ]]; then
  echo "BACKUP_S3_ENDPOINT must use https://" >&2
  exit 1
fi

AGE_ARGS=(--recipient "$BACKUP_AGE_RECIPIENT")
if [[ -n "${BACKUP_AGE_RECOVERY_RECIPIENT:-}" ]]; then
  AGE_ARGS+=(--recipient "$BACKUP_AGE_RECOVERY_RECIPIENT")
fi

KEEP_LAST="${BACKUP_KEEP_LAST:-7}"
if [[ ! "$KEEP_LAST" =~ ^[0-9]+$ ]] || (( 10#$KEEP_LAST < 1 )); then
  echo "BACKUP_KEEP_LAST must be a whole number, at least 1" >&2
  exit 1
fi
KEEP_LAST=$(( 10#$KEEP_LAST ))
PREFIX="${BACKUP_PREFIX:-postgres}"
# Strip leading and trailing slashes so keys never contain double slashes.
while [[ "$PREFIX" == /* ]]; do PREFIX="${PREFIX#/}"; done
while [[ "$PREFIX" == */ ]]; do PREFIX="${PREFIX%/}"; done
PREFIX="${PREFIX:-postgres}"
if [[ "$PREFIX" == *".."* || "$PREFIX" == *"//"* || "$PREFIX" =~ [[:space:]] ]]; then
  echo "BACKUP_PREFIX must not contain '..', '//', or whitespace" >&2
  exit 1
fi
ARCHIVE_PREFIX="${BACKUP_ARCHIVE_PREFIX:-linear-pad}"
if [[ ! "$ARCHIVE_PREFIX" =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
  echo "BACKUP_ARCHIVE_PREFIX must match ^[a-z0-9][a-z0-9-]*$" >&2
  exit 1
fi
HEARTBEAT="${BACKUP_HEARTBEAT_URL:-}"
if [[ -n "$HEARTBEAT" ]]; then
  while [[ "$HEARTBEAT" == */ ]]; do HEARTBEAT="${HEARTBEAT%/}"; done
  if [[ ! "$HEARTBEAT" =~ ^https://[^/[:space:]?#[:cntrl:]]+(/[^[:space:]?#[:cntrl:]]*)?$ ]]; then
    echo "BACKUP_HEARTBEAT_URL must use https:// with a host and without query strings or fragments" >&2
    exit 1
  fi
fi
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
RUN_ID="$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')"
STAGING_URI=""

log() { printf '[db-backup] %s\n' "$*"; }

heartbeat() {
  local suffix="${1:-}"
  [[ -n "$HEARTBEAT" ]] || return 0
  curl -fsS -m 15 -o /dev/null "${HEARTBEAT}${suffix}" || log "heartbeat ping failed (${suffix:-ok})"
}

aws_s3() { aws s3 "$@" --endpoint-url "$BACKUP_S3_ENDPOINT"; }

STAGING_UPLOAD=false
PIPE_PID=""

on_error() {
  # With -E a failing command substitution runs the trap in its subshell too;
  # leave the report to the parent, whose own assignment fails next.
  (( BASH_SUBSHELL == 0 )) || exit 1
  trap - ERR TERM INT
  if [[ -n "$PIPE_PID" ]]; then
    kill -TERM -- "-$PIPE_PID" 2>/dev/null || kill -TERM "$PIPE_PID" 2>/dev/null || true
    wait "$PIPE_PID" 2>/dev/null || true
    PIPE_PID=""
  fi
  log "backup FAILED at line $1"
  if [[ "$STAGING_UPLOAD" == true ]]; then
    aws_s3 rm "$STAGING_URI" --only-show-errors || log "could not remove the staging upload"
  fi
  heartbeat "/fail"
  exit 1
}
trap 'on_error $LINENO' ERR
trap 'on_error signal' TERM INT

# with_database <url> <program> [arguments]: the URL never reaches an argument list.
# Strips AWS_* credentials so pg_dump/psql never see bucket keys; pass
# KEEP_AWS_ENV=1 for tools (such as wal-g) that upload directly to S3.
with_database() {
  # libpq treats PGDATABASE as a database name, not a connection URI.
  local database_url="$1"
  shift
  local -a env_prefix=(env)
  if [[ "${KEEP_AWS_ENV:-0}" != "1" ]]; then
    env_prefix=(env -u AWS_ACCESS_KEY_ID -u AWS_SECRET_ACCESS_KEY -u AWS_SESSION_TOKEN)
  fi
  DUMP_URL="$database_url" "${env_prefix[@]}" python3 -c '
import os
import sys
from urllib.parse import parse_qsl, unquote, urlsplit

try:
    url = urlsplit(os.environ.pop("DUMP_URL"))
    if url.scheme not in ("postgres", "postgresql") or not url.hostname or not url.path[1:]:
        raise ValueError()
    options = {"sslmode": "PGSSLMODE", "connect_timeout": "PGCONNECT_TIMEOUT",
               "sslrootcert": "PGSSLROOTCERT", "channel_binding": "PGCHANNELBINDING",
               "application_name": "PGAPPNAME", "options": "PGOPTIONS"}
    for key, value in parse_qsl(url.query, keep_blank_values=True, strict_parsing=True):
        os.environ[options[key]] = value
    os.environ.update(PGHOST=unquote(url.hostname), PGPORT=str(url.port or 5432),
                      PGDATABASE=unquote(url.path[1:]))
    if url.username is not None:
        os.environ["PGUSER"] = unquote(url.username)
    if url.password is not None:
        os.environ["PGPASSWORD"] = unquote(url.password)
except (KeyError, ValueError):
    raise SystemExit("Invalid PostgreSQL backup URL or unsupported connection option")
for name in ("DATABASE_URL", "BACKUP_LEGACY_JOBS_DATABASE_URL"):
    os.environ.pop(name, None)
os.execvp(sys.argv[1], sys.argv[1:])
' "$@"
}

# Dumps omit ownership/ACLs (--no-owner --no-acl). After restoring into a fresh
# cluster, recreate roles/extensions and re-run database migrations / role-grant
# bootstrap before pointing services at it.
dump_database() {
  with_database "$1" pg_dump --format=custom --no-owner --no-acl
}

# Tells the app how old the newest backup is. The archive is already safe, so a
# database that cannot take the row only costs the warning, never the backup.
report_backup() {
  local name="$1" size="$2" started="$3"
  with_database "$DATABASE_URL" psql -v ON_ERROR_STOP=1 -v started="$started" -v size="$size" -v name="$name" -q <<'SQL' >/dev/null \
    || log "the app could not be told about this backup"
SET search_path TO erp, public;
INSERT INTO backup_runs (source, started_at, finished_at, ok, read_back, size_bytes, location)
VALUES ('hosted', to_timestamp(:'started'::bigint), now(), true, false, :'size'::bigint, :'name');
SQL
}

backup_database() {
  local database_url="$1" prefix="$2"
  local key s3_uri size listing name started pruned=0 kept=0
  started="$(date -u +%s)"
  key="${prefix}/${ARCHIVE_PREFIX}-${STAMP}-${RUN_ID}.dump.age"
  s3_uri="s3://${BACKUP_S3_BUCKET}/${key}"
  STAGING_URI="${s3_uri}.pending"

  log "dumping to ${s3_uri}"
  STAGING_UPLOAD=true
  # Run the streaming pipeline in its own process group so SIGTERM/INT traps
  # fire immediately and tear down pg_dump | age | aws before staging cleanup.
  set -m
  (
    set -o pipefail
    dump_database "$database_url" \
      | age "${AGE_ARGS[@]}" \
      | aws_s3 cp - "$STAGING_URI" --only-show-errors
  ) &
  PIPE_PID=$!
  set +m
  wait "$PIPE_PID"
  PIPE_PID=""

  size="$(aws s3api head-object --bucket "$BACKUP_S3_BUCKET" --key "${key}.pending" \
    --endpoint-url "$BACKUP_S3_ENDPOINT" --query ContentLength --output text)"
  if [[ ! "$size" =~ ^[0-9]+$ ]] || (( 10#$size < 1024 )); then
    log "uploaded object is ${size:-missing} bytes; refusing to count that as a backup"
    false
  fi
  # Publishing separately keeps interrupted and failed streams out of retention and restores.
  aws_s3 cp "$STAGING_URI" "$s3_uri" --only-show-errors
  aws_s3 rm "$STAGING_URI" --only-show-errors || log "could not remove the staging upload"
  STAGING_UPLOAD=false
  log "uploaded ${size} bytes"
  if [[ "$prefix" == "$PREFIX" ]]; then report_backup "${key##*/}" "$size" "$started"; fi

  # Never age out the sole backup: prune only after its replacement is published.
  listing="$(aws_s3 ls "s3://${BACKUP_S3_BUCKET}/${prefix}/")"
  while read -r name; do
    [[ "$name" =~ ^${ARCHIVE_PREFIX}-[0-9]{8}T[0-9]{6}Z(-[0-9a-f]{16})?\.dump\.age$ ]] || continue
    if (( kept < KEEP_LAST )); then
      kept=$((kept + 1))
      continue
    fi
    aws_s3 rm "s3://${BACKUP_S3_BUCKET}/${prefix}/${name}" --only-show-errors
    pruned=$((pruned + 1))
  done < <(printf '%s\n' "$listing" | awk '{print $4}' | sort -r)
  log "pruned ${pruned} older dump(s); keeping latest ${KEEP_LAST} successful backup(s)"
}

BACKUP_MODE="${BACKUP_MODE:-dump}"
if [[ "$BACKUP_MODE" != "dump" && "$BACKUP_MODE" != "walg" ]]; then
  echo "BACKUP_MODE must be 'dump' or 'walg'" >&2
  exit 1
fi

run_walg_backup() {
  local walg_prefix="s3://${BACKUP_S3_BUCKET}/${PREFIX}/walg"
  log "running WAL-G base backup to ${walg_prefix}"
  KEEP_AWS_ENV=1 with_database "$DATABASE_URL" env \
    WALG_S3_PREFIX="$walg_prefix" \
    AWS_ENDPOINT="$BACKUP_S3_ENDPOINT" \
    AWS_S3_FORCE_PATH_STYLE="${AWS_S3_FORCE_PATH_STYLE:-true}" \
    WALG_COMPRESSION_METHOD="${WALG_COMPRESSION_METHOD:-zstd}" \
    wal-g backup-push "${PGDATA:-/var/lib/postgresql/data}"
  KEEP_AWS_ENV=1 with_database "$DATABASE_URL" env \
    WALG_S3_PREFIX="$walg_prefix" \
    AWS_ENDPOINT="$BACKUP_S3_ENDPOINT" \
    AWS_S3_FORCE_PATH_STYLE="${AWS_S3_FORCE_PATH_STYLE:-true}" \
    wal-g delete retain FULL "$KEEP_LAST" --confirm
}

if [[ "$BACKUP_MODE" == "walg" ]]; then
  run_walg_backup
else
  backup_database "$DATABASE_URL" "$PREFIX"
  if [[ -n "${BACKUP_LEGACY_JOBS_DATABASE_URL:-}" ]]; then
    backup_database "$BACKUP_LEGACY_JOBS_DATABASE_URL" "${PREFIX%/}-legacy-jobs"
  fi
fi

heartbeat
log "done"
