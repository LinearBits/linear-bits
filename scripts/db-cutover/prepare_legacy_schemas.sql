-- Step 2 of the legacy -> unified cutover (docs/DATABASE.md, "Databases
-- migrated by the retired tree").
--
-- Run on the TARGET database right after the legacy snapshot was restored into
-- it with pg_restore, and before the unified migrations. It moves every schema
-- the legacy tree created out of the way (public -> legacy_public, linear_job ->
-- legacy_linear_job, kernel -> legacy_kernel, ...), recreates an empty public
-- schema, and moves the shared extensions back into it so the unified
-- migrations find them where they expect them. The legacy ledger ends up as
-- legacy_public.schema_migrations, so the migration engine sees a fresh
-- database and applies 001-009 and the timestamped migrations in full.
--
-- Idempotent: a database already prepared is left alone. A database that
-- already carries the unified tree is refused.
--
--   psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/db-cutover/prepare_legacy_schemas.sql

\set ON_ERROR_STOP on

BEGIN;

DO $$
DECLARE
  s record;
  ext record;
BEGIN
  IF to_regclass('legacy_public.schema_migrations') IS NOT NULL THEN
    RAISE NOTICE 'prepare_legacy_schemas: legacy_public.schema_migrations already exists; nothing to do';
    RETURN;
  END IF;
  IF to_regclass('public.schema_migrations') IS NULL THEN
    RAISE EXCEPTION 'prepare_legacy_schemas: public.schema_migrations not found; restore the legacy snapshot into this database first';
  END IF;
  IF EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '001_platform_extensions_and_schemas') THEN
    RAISE EXCEPTION 'prepare_legacy_schemas: this database already carries the unified tree; it runs on a restored legacy database only';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '001_arcade_schema') THEN
    RAISE EXCEPTION 'prepare_legacy_schemas: public.schema_migrations does not record the retired tree (001_arcade_schema missing)';
  END IF;

  FOR s IN
    SELECT nspname
    FROM pg_namespace
    WHERE nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
      AND nspname NOT LIKE 'pg\_%'
      AND nspname NOT LIKE 'legacy\_%'
    ORDER BY nspname
  LOOP
    EXECUTE format('ALTER SCHEMA %I RENAME TO %I', s.nspname, 'legacy_' || s.nspname);
    RAISE NOTICE 'prepare_legacy_schemas: % -> legacy_%', s.nspname, s.nspname;
  END LOOP;

  EXECUTE 'CREATE SCHEMA public';
  EXECUTE 'GRANT USAGE ON SCHEMA public TO PUBLIC';
  EXECUTE 'COMMENT ON SCHEMA public IS ''standard public schema''';

  -- The legacy tree created the shared extensions in public; the unified tree
  -- runs CREATE EXTENSION IF NOT EXISTS and then names public.gin_trgm_ops and
  -- friends, so they have to live in the new public again.
  FOR ext IN
    SELECT e.extname, e.extrelocatable
    FROM pg_extension e
    JOIN pg_namespace n ON n.oid = e.extnamespace
    WHERE n.nspname = 'legacy_public'
  LOOP
    IF ext.extrelocatable THEN
      EXECUTE format('ALTER EXTENSION %I SET SCHEMA public', ext.extname);
      RAISE NOTICE 'prepare_legacy_schemas: extension % -> public', ext.extname;
    ELSE
      RAISE EXCEPTION 'prepare_legacy_schemas: extension % is not relocatable; drop and recreate it by hand before continuing', ext.extname;
    END IF;
  END LOOP;

  -- The legacy tree pinned the database search_path to schemas that no longer
  -- exist under those names; the unified 001 sets it again.
  BEGIN
    EXECUTE format('ALTER DATABASE %I RESET search_path', current_database());
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'prepare_legacy_schemas: could not reset the database search_path (not the owner); the unified migrations set it';
  END;
END $$;

COMMIT;
