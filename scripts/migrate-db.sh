#!/usr/bin/env bash
# Apply the canonical Postgres migrations and seeds.
# Usage: DATABASE_URL=postgres://... ./scripts/migrate-db.sh
#
# Migrations go through the one Go engine (backend/shared/migrate) via ./cmd/migrate
# in backend/: the unified tree (001-009 and later timestamped files) in
# public.schema_migrations, plus optional ERP suite schema reconciliation when
# ../linear-erp is present (-tags erp_embedded). The seeds below are still
# applied with psql.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_ROOT="${LINEAR_BACKEND_ROOT:-$ROOT/backend}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Set DATABASE_URL to your Postgres connection string." >&2
  exit 1
fi
if [[ ! -d "$BACKEND_ROOT/db" ]]; then
  echo "Linear Pad backend db directory not found: $BACKEND_ROOT/db" >&2
  exit 1
fi

url_decode() {
  printf '%b' "${1//%/\\x}"
}

# Prints host:port/database for a connection string, without credentials, the
# way libpq and pgx resolve it: query-string or key/value overrides, then the
# PG* defaults. Loopback names count as one host.
database_identity() {
  local dsn="$1" host="" port="" dbname="" user="" rest authority query="" pair key value
  case "$dsn" in
    postgres://* | postgresql://*)
      rest="${dsn#*://}"
      case "$rest" in
        *\?*)
          query="${rest#*\?}"
          rest="${rest%%\?*}"
          ;;
      esac
      authority="${rest%%/*}"
      [[ "$rest" == */* ]] && dbname="$(url_decode "${rest#*/}")"
      if [[ "$authority" == *@* ]]; then
        user="${authority%@*}"
        user="$(url_decode "${user%%:*}")"
        authority="${authority##*@}"
      fi
      if [[ "$authority" == \[* ]]; then
        host="${authority%%]*}"
        host="${host#\[}"
        [[ "$authority" == *\]:* ]] && port="${authority##*]:}"
      elif [[ "$authority" == *,* ]]; then
        host="$authority"
      else
        host="${authority%%:*}"
        [[ "$authority" == *:* ]] && port="${authority#*:}"
      fi
      host="$(url_decode "$host")"
      local IFS='&'
      for pair in $query; do
        key="${pair%%=*}"
        value="$(url_decode "${pair#*=}")"
        case "$key" in
          host | hostaddr) host="$value" ;;
          port) port="$value" ;;
          dbname) dbname="$value" ;;
          user) user="$value" ;;
        esac
      done
      ;;
    *)
      for pair in $dsn; do
        key="${pair%%=*}"
        value="${pair#*=}"
        value="${value#\'}"
        value="${value%\'}"
        case "$key" in
          host | hostaddr) host="$value" ;;
          port) port="$value" ;;
          dbname) dbname="$value" ;;
          user) user="$value" ;;
        esac
      done
      ;;
  esac
  host="$(printf '%s' "${host:-${PGHOST:-}}" | tr '[:upper:]' '[:lower:]')"
  if [[ "$host" =~ ^(localhost|::1|127(\.[0-9]{1,3}){3})$ ]]; then
    host=localhost
  fi
  user="${user:-${PGUSER:-$(id -un)}}"
  [[ "$host" == *,* ]] || host="${host:-local socket}:${port:-${PGPORT:-5432}}"
  printf '%s/%s\n' "$host" "${dbname:-${PGDATABASE:-$user}}"
}

# The Go CLI migrates OWNER_DATABASE_URL when it is set, else the database
# DATABASE_CONNECTION picks; the seeds below go to DATABASE_URL. Refuse a run
# that would split them across two databases.
migration_target_var=DATABASE_URL
if [[ -n "${OWNER_DATABASE_URL:-}" ]]; then
  migration_target_var=OWNER_DATABASE_URL
else
  case "$(printf '%s' "${DATABASE_CONNECTION:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')" in
    public) migration_target_var=DATABASE_PUBLIC_URL ;;
    prod) migration_target_var=DATABASE_URL_PRODUCTION ;;
  esac
fi
migration_target="${!migration_target_var:-}"
if [[ -n "$migration_target" && "$migration_target" != "$DATABASE_URL" ]]; then
  migration_identity="$(database_identity "$migration_target")"
  seed_identity="$(database_identity "$DATABASE_URL")"
  if [[ "$migration_identity" != "$seed_identity" ]]; then
    echo "Refusing to run: migrations would go to $migration_target_var ($migration_identity)" >&2
    echo "but the seeds to DATABASE_URL ($seed_identity). Point both at the same database." >&2
    exit 1
  fi
fi

# Check numbering and filename rules before applying anything.
LINEAR_BACKEND_ROOT="$BACKEND_ROOT" "$ROOT/scripts/check-migrations.sh" --migrations-only

sha256_file() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    openssl dgst -sha256 "$1" | awk '{print $NF}'
  fi
}

# The engine takes the migration advisory lock, refuses a ledger another tree
# wrote (docs/DATABASE.md, "Databases migrated by the retired tree"), checks
# every applied checksum, applies the pending files in order (003 reads
# PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_DOMAIN), and honors
# MIGRATIONS_APPROVED_THROUGH in production. OWNER_DATABASE_URL, when set, is
# the role that migrates.
echo "==> Applying pending schema migrations (backend/shared/migrate)..."
(
  cd "$BACKEND_ROOT"
  migrate_tags=()
  if [[ -f "$BACKEND_ROOT/../../linear-erp/backend/go.mod" ]]; then
    migrate_tags+=(erp_embedded)
  fi
  if [[ -f "$BACKEND_ROOT/../../linear-job/backend/go.mod" ]]; then
    migrate_tags+=(jobs_embedded)
  fi
  if [[ -f "$BACKEND_ROOT/../extensions/study-journal/backend/go.mod" ]]; then
    migrate_tags+=(ext_study_journal)
  fi
  tag_args=()
  if (( ${#migrate_tags[@]} > 0 )); then
    tag_args=(-tags "${migrate_tags[*]}")
  fi
  GOWORK=off \
    APP_ENV="${APP_ENV:-development}" \
    MIGRATIONS_DIR="$BACKEND_ROOT/db/migrations" \
    go run ${tag_args[@]+"${tag_args[@]}"} ./cmd/migrate
)

apply_seed() {
  local name="$1"
  local file="$2"
  local count_sql="$3"
  local invariant_sql="${4:-select ($count_sql) > 0}"
  local exact_row_count="${5:-false}"
  local invariant_label="${6:-live-data}"
  local checksum
  checksum="$(sha256_file "$file")"
  {
    printf "set local statement_timeout = 0;\n"
    printf "set local lock_timeout = '90s';\n"
    printf "select pg_advisory_xact_lock(hashtextextended('linear-pad-seed:' || :'name', 0)) \\g /dev/null\n"
    printf "set local lock_timeout = '15s';\n"
    printf "select exists(select 1 from platform.seed_runs where name=:'name' and checksum=:'checksum' and status='applied') as seed_unchanged \\gset\n"
    printf '\\if :seed_unchanged\n'
    if [[ "$exact_row_count" == "true" ]]; then
      printf "select coalesce((select row_count from platform.seed_runs where name=:'name'), -1) = (%s) as seed_row_count_current \\gset\n" "$count_sql"
      printf '\\if :seed_row_count_current\n'
      printf '\\else\n'
      printf '%s\n' "do \$\$ begin raise exception 'Seed row-count invariant drift for $name'; end \$\$;"
      printf '\\endif\n'
    fi
    printf '\\else\n'
    sed -e '/^[[:space:]]*begin;[[:space:]]*$/d' \
        -e '/^[[:space:]]*commit;[[:space:]]*$/d' "$file"
    printf "\ninsert into platform.seed_runs(name, checksum, status, row_count, details, last_run_at)\n"
    printf "select :'name', :'checksum', 'applied', (%s), '{}'::jsonb, now()\n" "$count_sql"
    printf "on conflict (name) do update set checksum=excluded.checksum, status=excluded.status, row_count=excluded.row_count, details=excluded.details, last_run_at=excluded.last_run_at;\n"
    printf '\\endif\n'
    printf "select exists(select 1 from platform.seed_runs where name=:'name' and checksum=:'checksum' and status='applied') as seed_ledger_current \\gset\n"
    printf '\\if :seed_ledger_current\n'
    printf '\\else\n'
    printf '%s\n' "do \$\$ begin raise exception 'Seed checksum invariant drift for $name'; end \$\$;"
    printf '\\endif\n'
    printf "select coalesce((%s), false) as seed_source_current \\gset\n" "$invariant_sql"
    printf '\\if :seed_source_current\n'
    printf '\\else\n'
    printf '%s\n' "do \$\$ begin raise exception 'Seed $invariant_label invariant drift for $name'; end \$\$;"
    printf '\\endif\n'
  } | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v name="$name" -v checksum="$checksum" -1 -f -
}

module_enabled() {
  local want="$1"
  local raw="${MIGRATION_MODULES:-}"
  raw="$(printf '%s' "$raw" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')"
  case "$raw" in
    '' | all) return 0 ;;
    shop)
      case "$want" in
        base | identity | platform | erp) return 0 ;;
        *) return 1 ;;
      esac
      ;;
    *)
      [ "$want" = base ] && return 0
      case ",$raw," in
        *",$want,"*) return 0 ;;
        *) return 1 ;;
      esac
      ;;
  esac
}

if module_enabled learn; then
  echo "==> Synchronizing achievements..."
  apply_seed achievements "$BACKEND_ROOT/db/seeds/achievement_seed.sql" "select count(*)::bigint from learn.achievements"
fi

jobs_seed="$BACKEND_ROOT/../../linear-job/backend/db/seeds/jobtrace_seed.sql"
if module_enabled jobs && [[ -f "$jobs_seed" ]]; then
  echo "==> Synchronizing Linear Pad curated companies..."
  apply_seed jobtrace_companies "$jobs_seed" "select count(*)::bigint from jobs.jobtrace_companies"
fi

if module_enabled learn && [[ "${SEED_CONTENT:-}" == "1" || "${SEED_CONTENT:-}" == "true" ]]; then
  if [[ -f "$BACKEND_ROOT/db/seeds/content_seed.sql" ]]; then
    echo "==> Reconciling learning content seed..."
    apply_seed content "$BACKEND_ROOT/db/seeds/content_seed.sql" "select count(*)::bigint from learn.courses"
  else
    echo "SEED_CONTENT is set but backend/db/seeds/content_seed.sql is missing." >&2
    exit 1
  fi
  if [[ -f "$BACKEND_ROOT/db/seeds/enrichment_seed.sql" ]]; then
    echo "==> Reconciling content enrichment seed (gists/glyphs/patterns)..."
    apply_seed content_enrichment "$BACKEND_ROOT/db/seeds/enrichment_seed.sql" "select count(*)::bigint from learn.pattern_cards"
  fi
  if [[ -f "$BACKEND_ROOT/db/seeds/memory_room_seed.sql" ]]; then
    # Derived Memory Room digest + neighbour graph (learn.memory_room_specs and
    # memory_room_similar). Never touches memory_room_annotations, which holds
    # unregenerable operator work.
    echo "==> Reconciling memory room spec seed (specs/similar)..."
    MEMORY_ROOM_SOURCE_DIGEST="$(sed -nE 's/^-- Grammar [^,]+, source digest ([0-9a-f]+)\.$/\1/p' "$BACKEND_ROOT/db/seeds/memory_room_seed.sql" | head -1)"
    MEMORY_ROOM_SPEC_COUNT="$(sed -nE 's/^-- Authored room specs ([0-9]+)\.$/\1/p' "$BACKEND_ROOT/db/seeds/memory_room_seed.sql" | head -1)"
    MEMORY_ROOM_ASSET_COUNT="$(sed -nE 's/^-- Published image links ([0-9]+)\.$/\1/p' "$BACKEND_ROOT/db/seeds/memory_room_seed.sql" | head -1)"
    if [[ ! "$MEMORY_ROOM_SOURCE_DIGEST" =~ ^[0-9a-f]{16}$ ]]; then
      echo "Memory Room seed source digest is missing or invalid." >&2
      exit 1
    fi
    if [[ ! "$MEMORY_ROOM_SPEC_COUNT" =~ ^[1-9][0-9]*$ ]]; then
      echo "Memory Room seed spec count is missing or invalid." >&2
      exit 1
    fi
    if [[ ! "$MEMORY_ROOM_ASSET_COUNT" =~ ^[0-9]+$ ]]; then
      echo "Memory Room seed image count is missing or invalid." >&2
      exit 1
    fi
    apply_seed \
      memory_rooms \
      "$BACKEND_ROOT/db/seeds/memory_room_seed.sql" \
      "select count(*)::bigint from learn.memory_room_specs" \
      "select (select count(*)=$MEMORY_ROOM_SPEC_COUNT and count(distinct source_digest)=1 and min(source_digest)='$MEMORY_ROOM_SOURCE_DIGEST' from learn.memory_room_specs) and (select count(*)=$MEMORY_ROOM_ASSET_COUNT from learn.memory_room_assets)" \
      true \
      source-digest
  fi
fi

echo "==> Done. Set DATABASE_URL and the RUN_MIGRATIONS/RUN_CONTENT_SEED/RUN_JOBTRACE_SEED flags on the Railway backend service."
