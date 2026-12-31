#!/usr/bin/env bash
set +x
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <snapshot.dump> | --check-jobs | --check-client" >&2
  exit 2
fi

RESTORE_JOBS="${PRE_DEPLOY_RESTORE_JOBS:-}"
if [[ -n "$RESTORE_JOBS" && ! "$RESTORE_JOBS" =~ ^[1-4]$ ]]; then
  echo "ERROR: PRE_DEPLOY_RESTORE_JOBS must be an integer from 1 to 4." >&2
  exit 2
fi
[[ "$1" != --check-jobs ]] || exit 0

SNAPSHOT_FILE="$1"
if [[ "$SNAPSHOT_FILE" != --check-client && ! -s "$SNAPSHOT_FILE" ]]; then
  echo "ERROR: snapshot is missing or empty: $SNAPSHOT_FILE" >&2
  exit 1
fi
SNAPSHOT_PGSERVICE="${PGSERVICE:-}"
SNAPSHOT_PGSERVICEFILE="${PGSERVICEFILE:-}"
SNAPSHOT_PGPASSFILE="${PGPASSFILE:-}"

file_mode() {
  stat -c '%a' "$1" 2>/dev/null || stat -f '%Lp' "$1" 2>/dev/null
}

[[ "$SNAPSHOT_PGSERVICE" =~ ^[A-Za-z0-9._-]+$ ]] || {
  echo "ERROR: PGSERVICE must name the temporary snapshot service." >&2
  exit 1
}
for connection_file in "$SNAPSHOT_PGSERVICEFILE" "$SNAPSHOT_PGPASSFILE"; do
  [[ -f "$connection_file" ]] || {
    echo "ERROR: snapshot verification requires temporary libpq service and password files." >&2
    exit 1
  }
  mode="$(file_mode "$connection_file" || true)"
  [[ "$mode" == "600" ]] || {
    echo "ERROR: temporary libpq connection files must have mode 0600." >&2
    exit 1
  }
done

# Child PostgreSQL tools receive only the generated libpq file paths and service
# name. Ambient PG* values can override those files, so clear every exported one.
while IFS= read -r variable_name; do
  [[ "$variable_name" == PG* ]] && unset "$variable_name"
done < <(compgen -e)
PGSERVICE="$SNAPSHOT_PGSERVICE"
PGSERVICEFILE="$SNAPSHOT_PGSERVICEFILE"
PGPASSFILE="$SNAPSHOT_PGPASSFILE"
export PGSERVICE PGSERVICEFILE PGPASSFILE
unset BACKUP_DATABASE_URL DATABASE_URL

for tool in pg_restore createdb dropdb psql; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "ERROR: PostgreSQL 18 $tool is required." >&2
    exit 1
  }
  version="$($tool --version 2>/dev/null || true)"
  major="$(printf '%s' "$version" | sed -E 's/.*PostgreSQL\) ([0-9]+).*/\1/')"
  if [[ "$major" != "18" ]]; then
    echo "ERROR: $tool must be PostgreSQL 18; received ${version:-unknown}." >&2
    exit 1
  fi
done

[[ "$1" != --check-client ]] || exit 0

if [[ -z "$RESTORE_JOBS" ]]; then
  # The pre-deploy gate produces custom archives. Tar archives accept only a serial restore.
  RESTORE_JOBS=1
  if [[ -d "$SNAPSHOT_FILE" ]] || [[ "$(head -c 5 "$SNAPSHOT_FILE")" == PGDMP ]]; then
    RESTORE_JOBS=2
  fi
fi

OBJECT_COUNT="$(pg_restore --list "$SNAPSHOT_FILE" | awk '!/^;/ && NF { count += 1 } END { print count + 0 }')"
if [[ "$OBJECT_COUNT" -lt 1 ]]; then
  echo "ERROR: pg_restore --list found no restorable objects in $SNAPSHOT_FILE." >&2
  exit 1
fi

SCRATCH_DATABASE="linear_pad_restore_$(date -u +%Y%m%d%H%M%S)_$$_${RANDOM}"
if [[ ! "$SCRATCH_DATABASE" =~ ^linear_pad_restore_[0-9]{14}_[0-9]+_[0-9]+$ ]]; then
  echo "ERROR: refusing unsafe scratch database name." >&2
  exit 1
fi
MAINTENANCE_CONNINFO="service=$PGSERVICE"
SCRATCH_CONNINFO="service=$PGSERVICE dbname=$SCRATCH_DATABASE"

scratch_created=false
cleanup_scratch() {
  local cleanup_status=0
  if [[ "$scratch_created" == true ]]; then
    if dropdb --if-exists --force --maintenance-db="$MAINTENANCE_CONNINFO" \
      "$SCRATCH_DATABASE" >/dev/null; then
      scratch_created=false
    else
      echo "ERROR: failed to remove scratch database $SCRATCH_DATABASE." >&2
      cleanup_status=1
    fi
  fi
  return "$cleanup_status"
}
cleanup_scratch_on_exit() {
  local status=$?
  trap - EXIT INT TERM
  if ! cleanup_scratch && (( status == 0 )); then
    status=1
  fi
  exit "$status"
}
trap cleanup_scratch_on_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

createdb --maintenance-db="$MAINTENANCE_CONNINFO" "$SCRATCH_DATABASE"
scratch_created=true
pg_restore --exit-on-error --no-owner --no-acl --jobs="$RESTORE_JOBS" --dbname="$SCRATCH_CONNINFO" "$SNAPSHOT_FILE"
# Restored tables only: every database's own catalogs (pg_class, pg_attribute,
# ...) are relkind 'r' too, so counting all of pg_class passed an empty restore.
TABLE_COUNT="$(psql --dbname="$SCRATCH_CONNINFO" --no-psqlrc --tuples-only --no-align --set=ON_ERROR_STOP=1 \
  --command="select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r','p') and n.nspname not in ('pg_catalog', 'information_schema');")"
if [[ ! "$TABLE_COUNT" =~ ^[0-9]+$ ]] || [[ "$TABLE_COUNT" -lt 1 ]]; then
  echo "ERROR: scratch restore contains no tables." >&2
  exit 1
fi
if ! cleanup_scratch; then
  exit 1
fi
trap - EXIT INT TERM

printf '{"objectCount":%s,"tableCount":%s,"postgresMajor":18,"scratchRestoreVerified":true}\n' \
  "$OBJECT_COUNT" "$TABLE_COUNT"
