#!/usr/bin/env bash
# Schema hygiene audit for a database migrated with backend/db/migrations.
# Usage: DATABASE_URL=postgres://... ./scripts/db/db-schema-audit.sh
#
# Runs scripts/db/db-schema-audit.sql (primary keys, foreign-key indexes,
# row-level security consistency, duplicate indexes, SECURITY DEFINER
# search_path, timestamptz, retired helpers) and fails when any check
# returns a row. The rules are documented in docs/DATABASE.md.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Set DATABASE_URL to the migrated database to audit." >&2
  exit 1
fi

findings="$(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f "$ROOT/scripts/db/db-schema-audit.sql")"
if [[ -n "$findings" ]]; then
  echo "Schema audit found $(printf '%s\n' "$findings" | grep -c .) issue(s):" >&2
  printf '%s\n' "$findings" >&2
  exit 1
fi
echo "Schema audit clean: every check in scripts/db/db-schema-audit.sql returned zero rows."
