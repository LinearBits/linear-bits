-- Step 2 of the v1 -> v2 schema cutover (clean per-product schemas + single identity.users).
--
-- Run on the TARGET database right after restoring the v1 pg_dump snapshot and BEFORE running the v2 migrator:
--   psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/db-cutover/prepare_v1_schemas.sql
--
-- What it moves out of the way so v2 migrations run into clean target schemas:
--   * Renames v1 suite/product schemas to v1_<schema> (kernel, commerce, supply, finance,
--     people, crm_ops, analytics, automation, billing, linear_job, ml).
--   * Creates v1_public and moves EVERY non-extension object in public (tables, views,
--     materialized views, standalone sequences, user-defined types/domains, and functions/
--     procedures) into v1_public so public holds ONLY installed extensions afterwards.
--   * Keeps extension objects intact in public.

\set ON_ERROR_STOP on

BEGIN;

SET LOCAL statement_timeout = 0;
SET LOCAL lock_timeout = '60s';

DO $$
DECLARE
  s text;
  obj record;
  ident text;
BEGIN
  IF to_regnamespace('v1_public') IS NOT NULL THEN
    RAISE EXCEPTION 'prepare_v1_schemas: schema v1_public already exists on this database';
  END IF;
  IF to_regclass('public.schema_migrations') IS NULL THEN
    RAISE EXCEPTION 'prepare_v1_schemas: public.schema_migrations is missing; restore the v1 database first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = '001_platform_extensions_and_schemas') THEN
    RAISE EXCEPTION 'prepare_v1_schemas: public.schema_migrations does not record the v1 tree (001_platform_extensions_and_schemas missing)';
  END IF;
  IF EXISTS (SELECT 1 FROM public.schema_migrations WHERE version = 'base/001_extensions_and_ledger') THEN
    RAISE EXCEPTION 'prepare_v1_schemas: public.schema_migrations already records the v2 tree';
  END IF;

  FOREACH s IN ARRAY ARRAY[
    'kernel', 'commerce', 'supply', 'finance', 'people',
    'crm_ops', 'analytics', 'automation', 'billing', 'linear_job', 'ml'
  ]
  LOOP
    IF to_regnamespace(s) IS NOT NULL THEN
      IF to_regnamespace('v1_' || s) IS NOT NULL THEN
        RAISE EXCEPTION 'prepare_v1_schemas: target staging schema v1_% already exists', s;
      END IF;
      EXECUTE format('ALTER SCHEMA %I RENAME TO %I', s, 'v1_' || s);
    END IF;
  END LOOP;

  CREATE SCHEMA v1_public;

  -- Move views & materialized views first so any view dependency on public tables
  -- resolves cleanly while objects move into v1_public.
  FOR obj IN
    SELECT c.relname, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_depend d ON d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype = 'e'
    WHERE n.nspname = 'public' AND d.objid IS NULL AND c.relkind IN ('v', 'm')
    ORDER BY c.relname
  LOOP
    IF obj.relkind = 'm' THEN
      EXECUTE format('ALTER MATERIALIZED VIEW public.%I SET SCHEMA v1_public', obj.relname);
    ELSE
      EXECUTE format('ALTER VIEW public.%I SET SCHEMA v1_public', obj.relname);
    END IF;
  END LOOP;

  -- Move non-extension tables (their owned sequences and indexes move automatically).
  FOR obj IN
    SELECT c.relname, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_depend d ON d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype = 'e'
    WHERE n.nspname = 'public' AND d.objid IS NULL AND c.relkind IN ('r', 'p') AND NOT c.relispartition
    ORDER BY c.relname
  LOOP
    EXECUTE format('ALTER TABLE public.%I SET SCHEMA v1_public', obj.relname);
  END LOOP;

  -- Catch any remaining standalone sequences not owned by a table.
  FOR obj IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_depend d ON d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype = 'e'
    WHERE n.nspname = 'public' AND d.objid IS NULL AND c.relkind = 'S'
    ORDER BY c.relname
  LOOP
    EXECUTE format('ALTER SEQUENCE public.%I SET SCHEMA v1_public', obj.relname);
  END LOOP;

  -- Move any non-extension custom types / domains / enums / ranges.
  FOR obj IN
    SELECT t.typname, t.typtype
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    LEFT JOIN pg_depend d ON d.objid = t.oid AND d.classid = 'pg_type'::regclass AND d.deptype = 'e'
    WHERE n.nspname = 'public' AND d.objid IS NULL
      AND t.typtype IN ('c', 'd', 'e', 'r')
      AND t.typname NOT LIKE '\_%'
      AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = t.typrelid)
    ORDER BY t.typname
  LOOP
    IF obj.typtype = 'd' THEN
      EXECUTE format('ALTER DOMAIN public.%I SET SCHEMA v1_public', obj.typname);
    ELSE
      EXECUTE format('ALTER TYPE public.%I SET SCHEMA v1_public', obj.typname);
    END IF;
  END LOOP;

  -- Move all non-extension functions and procedures out of public so v2 base/module
  -- helpers start cleanly with zero collisions.
  FOR obj IN
    SELECT p.oid, p.prokind, p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    LEFT JOIN pg_depend d ON d.objid = p.oid AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e'
    WHERE n.nspname = 'public' AND d.objid IS NULL
    ORDER BY p.proname, args
  LOOP
    ident := format('public.%I(%s)', obj.proname, obj.args);
    IF obj.prokind = 'p' THEN
      EXECUTE format('ALTER PROCEDURE %s SET SCHEMA v1_public', ident);
    ELSE
      EXECUTE format('ALTER FUNCTION %s SET SCHEMA v1_public', ident);
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_depend d ON d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype = 'e'
    WHERE n.nspname = 'public' AND d.objid IS NULL
  ) THEN
    RAISE EXCEPTION 'prepare_v1_schemas: non-extension objects still remain in public after relocation';
  END IF;
END $$;

COMMIT;
