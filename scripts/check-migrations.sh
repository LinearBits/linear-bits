#!/usr/bin/env bash
# Verify canonical backend/db/migrations naming/numbering and required seeds.
#
# Usage:
#   ./scripts/check-migrations.sh                    # full check (CI, deploy gate)
#   ./scripts/check-migrations.sh --migrations-only  # skip seed file existence checks
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_ROOT="${LINEAR_BACKEND_ROOT:-$ROOT/backend}"
MIGRATIONS_DIR="$BACKEND_ROOT/db/migrations"
SEEDS_DIR="$BACKEND_ROOT/db/seeds"
mode="${1:---full}"

if [[ ! -d "$MIGRATIONS_DIR" ]]; then
  echo "Linear Pad backend migrations directory not found: $MIGRATIONS_DIR" >&2
  exit 1
fi

case "$mode" in
  --full|--migrations-only) ;;
  *)
    echo "Usage: $0 [--full|--migrations-only]" >&2
    exit 2
    ;;
esac

fail_migration_name() {
  echo "$1" >&2
  echo "Fix: migration files are NNN_lower_snake_case.sql (baseline) or YYYYMMDDHHMMSS_lower_snake_case.sql (preferred: npm run new-migration -- <module> <name>). Do not rename an already-applied migration." >&2
  exit 1
}

fail_migration_number() {
  echo "$1" >&2
  printf 'Fix: name it %03d_<lower_snake_case>.sql. (Or use YYYYMMDDHHMMSS_<lower_snake_case>.sql via `npm run new-migration -- <module> <name>`.) Numbers are never reused; renaming an already-applied migration orphans its ledger row.\n' "$(( $2 + 1 ))" >&2
  exit 1
}

# Keep retired list in sync with backend/shared/migrate/tree.go (checked by check-migrations.test.mjs).
MIGRATION_GRANDFATHERED_DUPLICATES=""
MIGRATION_RETIRED_NUMBERS=""
MIGRATION_RETIRED_DUPLICATE_NUMBERS=""
MIGRATION_UNAUTHORED_NUMBERS=""
MIGRATION_RESERVED_NUMBERS=" $MIGRATION_RETIRED_NUMBERS $MIGRATION_UNAUTHORED_NUMBERS "
KNOWN_MODULES=" base identity platform erp billing learn jobs collab video study_journal "

VALID_TIMESTAMP_AFTER=20261223950200
RLS_BYPASS_REMOVED_AT=20261214094616
DESTRUCTIVE_GUARD_AFTER=20261214114923
destructive_sql='(^|[^a-z0-9_])(drop[[:space:]]+(table|column|schema)|rename[[:space:]]+(to|column)|truncate|alter[[:space:]]+column[[:space:]]+[a-z0-9_"]+[[:space:]]+(set[[:space:]]+data[[:space:]]+)?type)([^a-z0-9_]|$)'

check_dir() {
  local dir="$1"
  local label="$2"
  local migration_numbers=""
  local migration_timestamps=""
  local migration_highest=0
  local local_count=0

  for f in "$dir"/*.sql; do
    [[ -e "$f" ]] || continue
    local_count=$(( local_count + 1 ))
    migration_count=$(( migration_count + 1 ))
    local name
    name="$(basename "$f")"
    if [[ "$name" =~ ^[0-9]{3}_[a-z0-9_]+\.sql$ ]]; then
      local number="${name:0:3}"
      migration_numbers="$migration_numbers $number"
      if (( 10#$number > migration_highest )); then
        migration_highest=$(( 10#$number ))
      fi
    elif [[ "$name" =~ ^[0-9]{14}_[a-z0-9_]+\.sql$ ]]; then
      local ts="${name:0:14}"
      migration_timestamps="$migration_timestamps $ts"
    else
      fail_migration_name "Migration filename is not NNN_lower_snake_case.sql or YYYYMMDDHHMMSS_lower_snake_case.sql: $name (module: $label)"
    fi
  done

  if (( local_count == 0 )); then
    return 0
  fi

  for ts in $(printf '%s\n' $migration_timestamps | sort -u); do
    local count=0
    for seen in $migration_timestamps; do
      if [[ "$seen" == "$ts" ]]; then
        count=$(( count + 1 ))
      fi
    done
    if (( count > 1 )); then
      fail_migration_name "Migration timestamp $ts has $count file(s); each timestamped migration must use a unique YYYYMMDDHHMMSS prefix (module: $label)."
    fi
  done

  for number in $(printf '%s\n' $migration_numbers | sort -u); do
    case "$MIGRATION_RESERVED_NUMBERS" in
      *" $number "*)
        fail_migration_number "Migration number $number is reserved and must never be claimed: ${number}_*.sql would apply below migrations that are already recorded." "$migration_highest"
        ;;
    esac
    local allowed=1
    case "$MIGRATION_GRANDFATHERED_DUPLICATES" in
      *" $number "*) allowed=2 ;;
    esac
    local count=0
    for seen in $migration_numbers; do
      if [[ "$seen" == "$number" ]]; then
        count=$(( count + 1 ))
      fi
    done
    if (( count != allowed )); then
      fail_migration_number "Migration number $number has $count file(s); the rule allows exactly $allowed. (module: $label)" "$migration_highest"
    fi
  done

  for f in "$dir"/*.sql; do
    [[ -e "$f" ]] || continue
    local name
    name="$(basename "$f")"
    [[ "$name" =~ ^[0-9]{14}_ ]] || continue
    local ts="${name:0:14}"
    (( 10#$ts > 10#$VALID_TIMESTAMP_AFTER )) || continue
    local mm=$(( 10#${ts:4:2} ))
    local dd=$(( 10#${ts:6:2} ))
    local hh=$(( 10#${ts:8:2} ))
    local mi=$(( 10#${ts:10:2} ))
    local ss=$(( 10#${ts:12:2} ))
    if (( mm < 1 || mm > 12 || dd < 1 || dd > 31 || hh > 23 || mi > 59 || ss > 59 )); then
      fail_migration_name "Migration $name in $label has an invalid UTC timestamp prefix ($ts); use npm run new-migration -- <module> <name>."
    fi
  done

  for f in "$dir"/*.sql; do
    [[ -e "$f" ]] || continue
    local name
    name="$(basename "$f")"
    [[ "$name" =~ ^[0-9]{14}_ ]] || continue
    (( 10#${name:0:14} > 10#$RLS_BYPASS_REMOVED_AT )) || continue
    if grep -q 'app\.bypass_rls' "$f"; then
      echo "Migration $name uses app.bypass_rls, which no policy honours since ${RLS_BYPASS_REMOVED_AT}_rls_bypass_role_boundary.sql (module: $label)." >&2
      echo "Fix: write tenant_isolation as USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid); migrations run as an owner that bypasses RLS." >&2
      exit 1
    fi
  done

  for f in "$dir"/*.sql; do
    [[ -e "$f" ]] || continue
    local name
    name="$(basename "$f")"
    [[ "$name" =~ ^[0-9]{14}_ ]] || continue
    (( 10#${name:0:14} > 10#$DESTRUCTIVE_GUARD_AFTER )) || continue
    if sed 's/--.*$//' "$f" | tr '[:upper:]' '[:lower:]' | grep -Eq "$destructive_sql" &&
       ! grep -Eq '^[[:space:]]*--[[:space:]]*allow-destructive:[[:space:]]*[^[:space:]]' "$f"; then
      echo "Migration $name drops, renames, truncates or retypes data without saying why (module: $label)." >&2
      echo "Fix: ship the expand step first (add, backfill, dual-write), drop in a later release, and mark the" >&2
      echo "     contract step with a line: -- allow-destructive: <why the serving release no longer needs it>" >&2
      exit 1
    fi
  done
}

migration_count=0
has_subdirs=0
for d in "$MIGRATIONS_DIR"/*/; do
  [[ -d "$d" ]] || continue
  has_subdirs=1
  mod="$(basename "$d")"
  case "$KNOWN_MODULES" in
    *" $mod "*) ;;
    *)
      echo "Unknown migration module directory: $d" >&2
      exit 1
      ;;
  esac
  check_dir "${d%/}" "$mod"
done

if (( has_subdirs == 1 )); then
  for f in "$MIGRATIONS_DIR"/*.sql; do
    if [[ -e "$f" ]]; then
      echo "Unexpected root SQL file inside modular migration tree: $f (place under a module directory)" >&2
      exit 1
    fi
  done
else
  check_dir "$MIGRATIONS_DIR" "root"
fi

# Validate co-located extension & sibling migration trees when present (skipped only when checking an isolated temporary LINEAR_BACKEND_ROOT without those trees).
extra_dirs=()
jobs_backend="$BACKEND_ROOT/../../linear-job/backend"
if [[ -n "${DATABASE_GATE_STAGED_ROOT:-}" ]]; then
  [[ "$BACKEND_ROOT" == "$DATABASE_GATE_STAGED_ROOT/backend" ]] || {
    echo "Staged backend and application roots disagree." >&2
    exit 1
  }
  jobs_backend="$DATABASE_GATE_STAGED_ROOT/.release-deps/linear-job/backend"
  extra_dirs=("$DATABASE_GATE_STAGED_ROOT/extensions/study-journal/backend/migrations/study_journal"
    "$DATABASE_GATE_STAGED_ROOT/.release-deps/linear-erp/backend/db/migrations/erp"
    "$jobs_backend/db/migrations/jobs")
elif [[ -z "${LINEAR_BACKEND_ROOT:-}" || "$LINEAR_BACKEND_ROOT" == "$ROOT/backend" ]]; then
  extra_dirs=("$ROOT/extensions/study-journal/backend/migrations/study_journal"
    "$ROOT/../linear-erp/backend/db/migrations/erp" "$ROOT/../linear-job/backend/db/migrations/jobs")
fi
for extra_mig in ${extra_dirs[@]+"${extra_dirs[@]}"}; do
  if [[ -d "$extra_mig" ]]; then
    check_dir "$extra_mig" "$(basename "$extra_mig")"
  fi
done

if (( migration_count == 0 )); then
  echo "No SQL migrations found in: $MIGRATIONS_DIR" >&2
  exit 1
fi

if [[ "$mode" == "--migrations-only" ]]; then
  echo "Migrations verified ($migration_count file(s)): $MIGRATIONS_DIR"
  exit 0
fi

if [[ ! -d "$SEEDS_DIR" ]]; then
  echo "Linear Pad backend seeds directory not found: $SEEDS_DIR" >&2
  exit 1
fi

missing_seeds=()
for seed in achievement_seed.sql content_seed.sql enrichment_seed.sql memory_room_seed.sql; do
  if [[ ! -s "$SEEDS_DIR/$seed" ]]; then
    missing_seeds+=("$seed")
  fi
done
if [[ -f "$jobs_backend/go.mod" && ! -s "$jobs_backend/db/seeds/jobtrace_seed.sql" ]]; then
  missing_seeds+=("$jobs_backend/db/seeds/jobtrace_seed.sql")
fi
if (( ${#missing_seeds[@]} > 0 )); then
  echo "Missing or empty embedded backend seed file(s) in $SEEDS_DIR: ${missing_seeds[*]}" >&2
  exit 1
fi

echo "Migrations and seeds verified ($migration_count migration(s)): $BACKEND_ROOT/db"
