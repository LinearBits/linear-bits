#!/usr/bin/env bash
# Reconcile public.schema_migrations.checksum with backend/db/migrations/*.sql on disk.
# Use only on a throwaway database on this machine after editing already-applied
# migration files: it rewrites the ledger that migrate-db.sh trusts to detect
# edited migrations, so it refuses any host that is not loopback or a socket path.
# Usage: DATABASE_URL=postgres://localhost/... ./scripts/db/resync-migration-checksums.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Set DATABASE_URL to your Postgres connection string." >&2
  exit 1
fi

url_decode() {
  printf '%b' "${1//%/\\x}"
}

# Prints every host libpq could connect to for a postgres:// URL, one per line:
# the authority host plus any host= or hostaddr= override in the query string.
# An empty host means the default, which is PGHOST or the local socket.
database_hosts() {
  local rest="${1#*://}" authority query="" host pair
  case "$rest" in
    *\?*)
      query="${rest#*\?}"
      rest="${rest%%\?*}"
      ;;
  esac
  authority="${rest%%/*}"
  authority="${authority##*@}"
  if [[ "$authority" == \[* ]]; then
    host="${authority%%]*}"
    host="${host#\[}"
  else
    host="${authority%%:*}"
  fi
  printf '%s\n' "$(url_decode "$host")"
  local IFS='&'
  for pair in $query; do
    case "$pair" in
      host=* | hostaddr=*) printf '%s\n' "$(url_decode "${pair#*=}")" ;;
    esac
  done
}

is_local_host() {
  [[ "${1:-}" =~ ^(localhost|::1|/.*|127(\.[0-9]{1,3}){3})$ ]]
}

case "$DATABASE_URL" in
  postgres://* | postgresql://*) ;;
  *)
    echo "DATABASE_URL must be a postgres:// URL." >&2
    exit 1
    ;;
esac
while IFS= read -r db_host; do
  [[ -n "$db_host" ]] || db_host="${PGHOST:-}"
  if [[ -n "$db_host" ]] && ! is_local_host "$db_host"; then
    echo "Refusing to rewrite migration checksums on '$db_host': this target is for a" >&2
    echo "throwaway database on this machine (see docs/DATABASE.md)." >&2
    exit 1
  fi
done < <(database_hosts "$DATABASE_URL")

sha256_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    openssl dgst -sha256 "$1" | awk '{print $NF}'
  fi
}

checksum_available="$(printf '%s\n' "
select exists (
  select 1 from information_schema.columns
  where table_schema='public' and table_name='schema_migrations' and column_name='checksum'
);" | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -At)"

if [[ "$checksum_available" != "t" ]]; then
  echo "schema_migrations.checksum is missing — run make db-migrate first." >&2
  exit 1
fi

updated=0
while IFS= read -r -d '' f; do
  version="$f"
  version="${version#"$ROOT/backend/db/migrations/"}"
  version="${version#"$ROOT/extensions/study-journal/backend/migrations/"}"
  version="${version#"$ROOT/../linear-erp/backend/db/migrations/"}"
  version="${version#"$ROOT/../linear-job/backend/db/migrations/"}"
  version="${version%.sql}"
  checksum="$(sha256_file "$f")"
  applied="$(printf '%s\n' \
    "select exists(select 1 from public.schema_migrations where version = :'version');" \
    | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -At -v version="$version")"
  if [[ "$applied" != "t" ]]; then
    continue
  fi
  recorded="$(printf '%s\n' \
    "select coalesce((select checksum from public.schema_migrations where version = :'version'), '');" \
    | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -At -v version="$version")"
  if [[ "$recorded" == "$checksum" ]]; then
    continue
  fi
  printf '%s\n' \
    "update public.schema_migrations set checksum=:'checksum' where version=:'version';" \
    | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -v version="$version" -v checksum="$checksum"
  echo "    - $version"
  updated=$((updated + 1))
done < <(find "$ROOT/backend/db/migrations" \
  "$ROOT/extensions/study-journal/backend/migrations" \
  "$ROOT/../linear-erp/backend/db/migrations" \
  "$ROOT/../linear-job/backend/db/migrations" \
  -type f -name '*.sql' 2>/dev/null | sort | tr '\n' '\0')

if [[ "$updated" -eq 0 ]]; then
  echo "Migration checksums already match backend/db/migrations/."
else
  echo "Updated $updated migration checksum(s)."
fi
