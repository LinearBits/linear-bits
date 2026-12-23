#!/usr/bin/env bash
# The shop's own nightly backup. It runs inside the `backup` service of
# docker-compose.yml, beside the database.
#
#   nightly-backup.sh        back up at BACKUP_TIME every day, for as long as it runs
#   nightly-backup.sh once   back up now
#
# Every copy is one folder, nightly-<date>-<time>: the database, the uploads and
# their checksums, in the layout self-host.sh verify and restore read. A copy is
# only kept after it was restored into a scratch database, and only then are the
# oldest ones deleted. How each run ended is written to the backup_runs table,
# which the app reads to warn when the newest good copy is too old.
#
# BACKUP_KEEP (14) copies stay. BACKUP_DIR and UPLOADS_DIR are the two mounts,
# BACKUP_LABEL is the folder's name on the computer itself.
set -euo pipefail
umask 077

folder="${BACKUP_DIR:-/backups}"
uploads="${UPLOADS_DIR:-/uploads}"
label="${BACKUP_LABEL:-$folder}"
keep="${BACKUP_KEEP:-14}"
at="${BACKUP_TIME:-02:30}"
marker=.linearbits-backups
min_free_kb=524288

say() { printf '%s backup: %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }

case "$keep" in '' | *[!0-9]* | 0) say "BACKUP_KEEP must be a whole number, at least 1" >&2; exit 2 ;; esac
[[ "$at" =~ ^([01][0-9]|2[0-3]):[0-5][0-9]$ ]] || { say "BACKUP_TIME must look like 02:30" >&2; exit 2; }

database="${PGDATABASE:?PGDATABASE is required}"
scratch=''
partial=''
problem=''

# GNU date in the container, BSD date on a Mac.
day_of() { date -d "@$1" +%Y%m%d 2>/dev/null || date -r "$1" +%Y%m%d; }

query() { psql -v ON_ERROR_STOP=1 -qAt "$@"; }

# Counts of what a shop cannot lose, in the order companies, sales, journals.
counts() {
  query -d "$1" -F ' ' -c "SET search_path TO public, kernel, commerce, finance;
    SELECT (SELECT count(*) FROM companies), (SELECT count(*) FROM sales), (SELECT count(*) FROM journals)"
}

# record <ok> <started, seconds> <size> <location> <error>
record() {
  query -v ok="$1" -v started="$2" -v size="$3" -v location="$4" -v problem="$5" >/dev/null <<'SQL' ||
SET search_path TO public, kernel;
INSERT INTO backup_runs (source, started_at, finished_at, ok, read_back, size_bytes, location, error)
VALUES ('nightly', to_timestamp(:'started'::bigint), now(), :'ok'::boolean, :'ok'::boolean,
        :'size'::bigint, NULLIF(:'location', ''), NULLIF(left(:'problem', 500), ''));
SQL
    say "the result could not be written to the database" >&2
}

clean_up() {
  [ -z "$partial" ] || rm -rf "$partial"
  [ -z "$scratch" ] || dropdb --if-exists --force "$scratch" >/dev/null 2>&1 || true
  partial='' scratch=''
}

complete() { [ -f "$1/database.dump" ] && [ -f "$1/uploads.tar" ] && [ -f "$1/checksums.txt" ]; }

# The good copies, oldest first.
copies() {
  local dir
  for dir in "$folder"/nightly-[0-9]*; do
    case "$dir" in *.partial) continue ;; esac
    if complete "$dir"; then printf '%s\n' "${dir##*/}"; fi
  done | sort
}

# make <folder>: sets `problem` and returns 1 when the copy is not good.
make() {
  local target="$1" free before after size
  problem="the backup folder $label is not there: plug the disk in, then run self-host.sh up"
  [ -f "$folder/$marker" ] || return 1
  rm -rf "$folder"/nightly-*.partial
  problem="the backup folder $label cannot be written to"
  mkdir "$target.partial" 2>/dev/null || return 1
  partial="$target.partial"
  problem="less than 512 MB is free in $label"
  free="$(df -Pk "$folder" | awk 'NR == 2 { print $4 }')"
  case "$free" in '' | *[!0-9]*) ;; *) [ "$free" -ge "$min_free_kb" ] || return 1 ;; esac

  problem='the database could not be read'
  before="$(counts "$database")" || return 1
  pg_dump -d "$database" -Fc -f "$partial/database.dump" || return 1
  problem='the uploaded files could not be read'
  # 1 means a file changed while it was read; the copy still holds all of it.
  tar -C "$uploads" -cf "$partial/uploads.tar" . || [ $? = 1 ] || return 1
  problem="the copy could not be written to $label"
  (cd "$partial" && sha256sum database.dump uploads.tar >checksums.txt) || return 1

  problem='the copy could not be read back'
  (cd "$partial" && sha256sum -c checksums.txt >/dev/null) || return 1
  tar -tf "$partial/uploads.tar" >/dev/null || return 1
  scratch="backup_check_$(date +%s)_$$"
  createdb "$scratch" || return 1
  pg_restore -d "$scratch" --exit-on-error "$partial/database.dump" || return 1
  after="$(counts "$scratch")" || return 1
  problem="the copy holds less than the shop: $after companies, sales and journals, where the shop had $before"
  awk -v a="$after" -v b="$before" 'BEGIN { split(a, x, " "); split(b, y, " "); for (i = 1; i <= 3; i++) if (x[i] + 0 < y[i] + 0) exit 1 }' || return 1

  problem="the copy could not be kept in $label"
  # The container writes as root; the copy belongs to whoever owns the folder.
  chown -R --reference="$folder" "$partial" 2>/dev/null || true
  mv "$partial" "$target" || return 1
  partial=''
  problem=''
}

once() {
  local name started size extra
  started="$(date +%s)"
  name="nightly-$(date +%Y%m%d-%H%M%S)"
  if ! make "$folder/$name"; then
    clean_up
    say "FAILED: $problem" >&2
    record false "$started" 0 '' "$problem"
    return 1
  fi
  clean_up
  size="$(cat "$folder/$name"/* | wc -c | tr -d ' ')"
  record true "$started" "$size" "$label/$name" ''
  say "$label/$name is written and reads back ($size bytes)"
  extra=$(($(copies | wc -l) - keep))
  if [ "$extra" -gt 0 ]; then
    # Never the one just made: after the clock went back it sorts before the rest.
    copies | grep -vxF "$name" | head -n "$extra" | while read -r name; do
      rm -rf "${folder:?}/$name"
      say "deleted $label/$name; the newest $keep are kept"
    done
  fi
}

# The last moment a backup was due, as a copy made then would be named.
last_due() {
  local now day
  now="$(date +%s)"
  day="$(date +%Y%m%d)"
  [[ "$(date +%H:%M)" < "$at" ]] && day="$(day_of $((now - 86400)))"
  printf 'nightly-%s-%s00' "$day" "${at/:/}"
}

# A computer that was off at night backs up when it is on again.
due() {
  local now newest='' name
  now="nightly-$(date +%Y%m%d-%H%M%S)"
  while read -r name; do
    # A copy dated in the future was made while the clock was wrong.
    if [[ -n "$name" && ! "$name" > "$now" ]]; then newest="$name"; fi
  done < <(copies)
  [[ "$newest" < "$(last_due)" ]]
}

rest() { sleep "$1" & wait $! || true; }

# On a new install the app is still making its tables.
wait_for_tables() {
  local i
  for i in $(seq 1 60); do
    [ "$(query -c "SET search_path TO public, kernel; SELECT to_regclass('backup_runs') IS NOT NULL" 2>/dev/null)" = t ] && return 0
    rest 15
  done
  say "the app has not made its tables yet; backing up all the same" >&2
}

# A computer that lost power during a check leaves its scratch database behind.
drop_old_scratch() {
  local name
  query -d "$database" -c "SELECT datname FROM pg_database d WHERE datname ~ '^backup_check_[0-9]+_[0-9]+\$'
      AND NOT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datname = d.datname)" 2>/dev/null |
    while read -r name; do dropdb --if-exists "$name" >/dev/null 2>&1 || true; done
}

trap 'clean_up' EXIT
trap 'exit 143' TERM INT

case "${1:-}" in
  once) once ;;
  '')
    say "every day at $at into $label, keeping $keep"
    wait_for_tables
    drop_old_scratch || true
    while :; do
      if ! due; then rest 300; elif once; then :; else rest 3600; fi
    done
    ;;
  *) sed -n '2,17p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
