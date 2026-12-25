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
  echo "Fix: migration files are NNN_lower_snake_case.sql (legacy) or YYYYMMDDHHMMSS_lower_snake_case.sql (preferred: npm run new-migration -- <name>). Do not rename an already-applied migration." >&2
  exit 1
}

fail_migration_number() {
  echo "$1" >&2
  printf 'Fix: name it %03d_<lower_snake_case>.sql. (Or use YYYYMMDDHHMMSS_<lower_snake_case>.sql via `npm run new-migration -- <name>`.) Numbers are never reused; renaming an already-applied migration orphans its ledger row.\n' "$(( $2 + 1 ))" >&2
  exit 1
}

# Migration numbering. The one migration engine (backend/shared/migrate, run by
# the Pad API at boot and by scripts/migrate-db.sh) applies files in lexical
# order and keys public.schema_migrations on the full basename. A new file that
# reuses an existing number therefore sorts before its already-applied sibling:
# it runs first on a fresh database and last on production. One tree, two DDL
# sequences.
#
# This block must stay self-contained in this file. scripts/pre-deploy-database-gate.sh
# verify_database_tree() runs this script from a `git archive` containing only
# `backend/db` and `scripts/check-migrations.sh`, so moving the lists or the
# helpers into a sibling file would break production backend deploys.
#
# The unified tree (001-009, re-baselined 2026-11-30) has no grandfathered
# duplicates, retired numbers or unauthored gaps, so every list below is empty.
# They stay because the mechanism is how a future deletion is recorded: a
# migration deleted after it was applied somewhere is reserved here and
# retired in retiredMigrationVersions (backend/shared/migrate) in the same
# change, and scripts/check-migrations.test.mjs holds the two to each other
# exactly, so neither list may carry an entry the other lacks.
MIGRATION_GRANDFATHERED_DUPLICATES=""
MIGRATION_RETIRED_NUMBERS=""
MIGRATION_RETIRED_DUPLICATE_NUMBERS=""
MIGRATION_UNAUTHORED_NUMBERS=""
MIGRATION_RESERVED_NUMBERS=" $MIGRATION_RETIRED_NUMBERS $MIGRATION_UNAUTHORED_NUMBERS "

migration_numbers=""
migration_timestamps=""
migration_highest=0
migration_count=0
for f in "$MIGRATIONS_DIR"/*.sql; do
  [[ -e "$f" ]] || continue
  migration_count=$(( migration_count + 1 ))
  name="$(basename "$f")"
  if [[ "$name" =~ ^[0-9]{3}_[a-z0-9_]+\.sql$ ]]; then
    number="${name:0:3}"
    migration_numbers="$migration_numbers $number"
    # 10# forces base ten: bare 038 and 092 are invalid octal and abort under set -e.
    if (( 10#$number > migration_highest )); then
      migration_highest=$(( 10#$number ))
    fi
  elif [[ "$name" =~ ^[0-9]{14}_[a-z0-9_]+\.sql$ ]]; then
    ts="${name:0:14}"
    migration_timestamps="$migration_timestamps $ts"
  else
    fail_migration_name "Migration filename is not NNN_lower_snake_case.sql or YYYYMMDDHHMMSS_lower_snake_case.sql: $name"
  fi
done

if (( migration_count == 0 )); then
  echo "No SQL migrations found in: $MIGRATIONS_DIR" >&2
  exit 1
fi

for ts in $(printf '%s\n' $migration_timestamps | sort -u); do
  count=0
  for seen in $migration_timestamps; do
    if [[ "$seen" == "$ts" ]]; then
      count=$(( count + 1 ))
    fi
  done
  if (( count > 1 )); then
    fail_migration_name "Migration timestamp $ts has $count file(s); each timestamped migration must use a unique YYYYMMDDHHMMSS prefix."
  fi
done

for number in $(printf '%s\n' $migration_numbers | sort -u); do
  case "$MIGRATION_RESERVED_NUMBERS" in
    *" $number "*)
      fail_migration_number "Migration number $number is reserved and must never be claimed: ${number}_*.sql would apply below migrations that are already recorded." "$migration_highest"
      ;;
  esac
  allowed=1
  case "$MIGRATION_GRANDFATHERED_DUPLICATES" in
    *" $number "*) allowed=2 ;;
  esac
  count=0
  for seen in $migration_numbers; do
    if [[ "$seen" == "$number" ]]; then
      count=$(( count + 1 ))
    fi
  done
  if (( count != allowed )); then
    fail_migration_number "Migration number $number has $count file(s); the rule allows exactly $allowed." "$migration_highest"
  fi
done

# Timestamped migrations after VALID_TIMESTAMP_AFTER must use real UTC calendar
# timestamps (MM 01-12, DD 01-31, HH 00-23, MI 00-59, SS 00-59) rather than
# synthetic hour/minute sorting hacks (seven earlier Dec 2026 files are
# grandfathered because they are already applied).
VALID_TIMESTAMP_AFTER=20261223950200
for f in "$MIGRATIONS_DIR"/*.sql; do
  name="$(basename "$f")"
  [[ "$name" =~ ^[0-9]{14}_ ]] || continue
  ts="${name:0:14}"
  (( 10#$ts > 10#$VALID_TIMESTAMP_AFTER )) || continue
  mm=$(( 10#${ts:4:2} ))
  dd=$(( 10#${ts:6:2} ))
  hh=$(( 10#${ts:8:2} ))
  mi=$(( 10#${ts:10:2} ))
  ss=$(( 10#${ts:12:2} ))
  if (( mm < 1 || mm > 12 || dd < 1 || dd > 31 || hh > 23 || mi > 59 || ss > 59 )); then
    fail_migration_name "Migration $name has an invalid UTC timestamp prefix ($ts); use npm run new-migration -- <name>."
  fi
done

# Row-level security has no session bypass since 20261214094616: cross-tenant
# work connects as a role that bypasses RLS itself (RLS_BYPASS_DATABASE_URL, or
# the schema owner for migrations). A later migration that reads or sets
# app.bypass_rls would quietly bring the soft bypass back.
RLS_BYPASS_REMOVED_AT=20261214094616
for f in "$MIGRATIONS_DIR"/*.sql; do
  name="$(basename "$f")"
  [[ "$name" =~ ^[0-9]{14}_ ]] || continue
  (( 10#${name:0:14} > 10#$RLS_BYPASS_REMOVED_AT )) || continue
  if grep -q 'app\.bypass_rls' "$f"; then
    echo "Migration $name uses app.bypass_rls, which no policy honours since ${RLS_BYPASS_REMOVED_AT}_rls_bypass_role_boundary.sql." >&2
    echo "Fix: write tenant_isolation as USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid); migrations run as an owner that bypasses RLS." >&2
    exit 1
  fi
done

# Expand/contract: the release that is still serving reads the old shape while
# the next one migrates, so a migration after DESTRUCTIVE_GUARD_AFTER that drops
# or renames a table, column or schema, truncates, or changes a column's type
# must say why on a line of its own: -- allow-destructive: <reason>.
DESTRUCTIVE_GUARD_AFTER=20261214114923
destructive_sql='(^|[^a-z0-9_])(drop[[:space:]]+(table|column|schema)|rename[[:space:]]+(to|column)|truncate|alter[[:space:]]+column[[:space:]]+[a-z0-9_"]+[[:space:]]+(set[[:space:]]+data[[:space:]]+)?type)([^a-z0-9_]|$)'
for f in "$MIGRATIONS_DIR"/*.sql; do
  name="$(basename "$f")"
  [[ "$name" =~ ^[0-9]{14}_ ]] || continue
  (( 10#${name:0:14} > 10#$DESTRUCTIVE_GUARD_AFTER )) || continue
  if sed 's/--.*$//' "$f" | tr '[:upper:]' '[:lower:]' | grep -Eq "$destructive_sql" &&
     ! grep -Eq '^[[:space:]]*--[[:space:]]*allow-destructive:[[:space:]]*[^[:space:]]' "$f"; then
    echo "Migration $name drops, renames, truncates or retypes data without saying why." >&2
    echo "Fix: ship the expand step first (add, backfill, dual-write), drop in a later release, and mark the" >&2
    echo "     contract step with a line: -- allow-destructive: <why the serving release no longer needs it>" >&2
    exit 1
  fi
done

if [[ "$mode" == "--migrations-only" ]]; then
  echo "Migrations verified ($migration_count file(s)): $MIGRATIONS_DIR"
  exit 0
fi

if [[ ! -d "$SEEDS_DIR" ]]; then
  echo "Linear Pad backend seeds directory not found: $SEEDS_DIR" >&2
  exit 1
fi

missing_seeds=()
for seed in achievement_seed.sql content_seed.sql enrichment_seed.sql jobtrace_seed.sql memory_room_seed.sql; do
  if [[ ! -s "$SEEDS_DIR/$seed" ]]; then
    missing_seeds+=("$seed")
  fi
done
if (( ${#missing_seeds[@]} > 0 )); then
  echo "Missing or empty embedded backend seed file(s) in $SEEDS_DIR: ${missing_seeds[*]}" >&2
  exit 1
fi

echo "Migrations and seeds verified ($migration_count migration(s)): $BACKEND_ROOT/db"
