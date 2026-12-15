#!/usr/bin/env bash
set -euo pipefail

# Initializes required PostgreSQL extensions, a least-privilege application
# runtime role (NOSUPERUSER NOBYPASSRLS) so FORCE ROW LEVEL SECURITY applies at
# runtime while OWNER_DATABASE_URL owns migrations and seeding, and the
# NOSUPERUSER BYPASSRLS role behind RLS_BYPASS_DATABASE_URL for cross-tenant
# platform work. The API grants both roles their DML when it migrates.
APP_USER="${APP_DB_USER:-linear_pad_app}"
APP_PASSWORD="${APP_DB_PASSWORD:-linear_pad_app_local}"
BYPASS_USER="${RLS_BYPASS_DB_USER:-linear_pad_rls_bypass}"
BYPASS_PASSWORD="${RLS_BYPASS_DB_PASSWORD:-linear_pad_rls_bypass_local}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_user="$APP_USER" \
  -v app_password="$APP_PASSWORD" \
  -v bypass_user="$BYPASS_USER" \
  -v bypass_password="$BYPASS_PASSWORD" \
  -v db_name="$POSTGRES_DB" <<'SQL'
SELECT format(
  'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE',
  :'app_user',
  :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec

SELECT format(
  'ALTER ROLE %I WITH PASSWORD %L NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE',
  :'app_user',
  :'app_password'
) \gexec

SELECT format('GRANT CONNECT, TEMP ON DATABASE %I TO %I', :'db_name', :'app_user') \gexec
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user') \gexec

SELECT format(
  'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER BYPASSRLS NOCREATEDB NOCREATEROLE',
  :'bypass_user',
  :'bypass_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'bypass_user') \gexec

SELECT format(
  'ALTER ROLE %I WITH PASSWORD %L NOSUPERUSER BYPASSRLS NOCREATEDB NOCREATEROLE',
  :'bypass_user',
  :'bypass_password'
) \gexec

SELECT format('GRANT CONNECT, TEMP ON DATABASE %I TO %I', :'db_name', :'bypass_user') \gexec
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'bypass_user') \gexec

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
SQL
