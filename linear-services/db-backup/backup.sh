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
#   BACKUP_AGE_RECOVERY_RECIPIENT  second age public key for the same archive
#   BACKUP_KEEP_LAST       default 7; prune only after a successful replacement
#   BACKUP_HEARTBEAT_URL   Better Stack heartbeat; <url>/fail is pinged on error
#   BACKUP_PREFIX          default postgres
# -E: the ERR trap must also fire for a failure inside a function (aws_s3,
# heartbeat), or that failure exits through set -e without the /fail ping.
set -Eeuo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_S3_BUCKET:?BACKUP_S3_BUCKET is required}"
: "${BACKUP_S3_ENDPOINT:?BACKUP_S3_ENDPOINT is required}"
: "${BACKUP_AGE_RECIPIENT:?BACKUP_AGE_RECIPIENT is required}"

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
HEARTBEAT="${BACKUP_HEARTBEAT_URL:-}"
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

on_error() {
  # With -E a failing command substitution runs the trap in its subshell too;
  # leave the report to the parent, whose own assignment fails next.
  (( BASH_SUBSHELL == 0 )) || exit 1
  trap - ERR
  log "backup FAILED at line $1"
  if [[ "$STAGING_UPLOAD" == true ]]; then
    aws_s3 rm "$STAGING_URI" --only-show-errors || log "could not remove the staging upload"
  fi
  heartbeat "/fail"
  exit 1
}
trap 'on_error $LINENO' ERR

backup_database() {
  local database_url="$1" prefix="$2"
  local key s3_uri size listing name pruned=0 kept=0
  key="${prefix}/linear-pad-${STAMP}-${RUN_ID}.dump.age"
  s3_uri="s3://${BACKUP_S3_BUCKET}/${key}"
  STAGING_URI="${s3_uri}.pending"

  log "dumping to ${s3_uri}"
  # Pass the database URI via PGDATABASE in the child environment rather than
  # argv so credentials never appear in /proc/<pid>/cmdline or ps output.
  STAGING_UPLOAD=true
  PGDATABASE="$database_url" pg_dump --format=custom --no-owner --no-acl \
    | age "${AGE_ARGS[@]}" \
    | aws_s3 cp - "$STAGING_URI" --only-show-errors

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

  # Never age out the sole backup: prune only after its replacement is published.
  listing="$(aws_s3 ls "s3://${BACKUP_S3_BUCKET}/${prefix}/")"
  while read -r name; do
    [[ "$name" =~ ^linear-pad-[0-9]{8}T[0-9]{6}Z(-[0-9a-f]{16})?\.dump\.age$ ]] || continue
    if (( kept < KEEP_LAST )); then
      kept=$((kept + 1))
      continue
    fi
    aws_s3 rm "s3://${BACKUP_S3_BUCKET}/${prefix}/${name}" --only-show-errors
    pruned=$((pruned + 1))
  done < <(printf '%s\n' "$listing" | awk '{print $4}' | sort -r)
  log "pruned ${pruned} older dump(s); keeping latest ${KEEP_LAST} successful backup(s)"
}

backup_database "$DATABASE_URL" "$PREFIX"
if [[ -n "${BACKUP_LEGACY_JOBS_DATABASE_URL:-}" ]]; then
  backup_database "$BACKUP_LEGACY_JOBS_DATABASE_URL" "${PREFIX%/}-legacy-jobs"
fi

heartbeat
log "done"
