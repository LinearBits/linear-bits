-- Migration 001: Platform extensions, canonical schemas, lifecycle ledger, and core SQL helpers.
-- Greenfield Enterprise Unified Schema for LinearBits (Pad + Learn + Jobs + Embedded Linear ERP).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    CREATE EXTENSION IF NOT EXISTS vector;
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS kernel;
CREATE SCHEMA IF NOT EXISTS commerce;
CREATE SCHEMA IF NOT EXISTS supply;
CREATE SCHEMA IF NOT EXISTS finance;
CREATE SCHEMA IF NOT EXISTS people;
CREATE SCHEMA IF NOT EXISTS crm_ops;
CREATE SCHEMA IF NOT EXISTS analytics;
CREATE SCHEMA IF NOT EXISTS automation;
CREATE SCHEMA IF NOT EXISTS billing;
CREATE SCHEMA IF NOT EXISTS linear_job;

-- Make every session resolve public followed by the 8 ERP suite schemas.
SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
  EXECUTE format(
    'ALTER DATABASE %I SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation',
    current_database()
  );
EXCEPTION WHEN insufficient_privilege THEN
  NULL;
END $$;

-- Deterministic System Tenant & System Company identifiers for platform-scoped rows.
CREATE OR REPLACE FUNCTION kernel.system_tenant_id() RETURNS uuid
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$ SELECT '00000000-0000-4000-8000-000000000001'::uuid; $$;

CREATE OR REPLACE FUNCTION kernel.system_company_id() RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$ SELECT '00000000-0000-4000-8000-000000000001'::text; $$;

CREATE TABLE IF NOT EXISTS public.schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now(),
  checksum text
);

ALTER TABLE public.schema_migrations ADD COLUMN IF NOT EXISTS checksum text;
COMMENT ON COLUMN public.schema_migrations.checksum IS
  'SHA-256 of the exact migration file applied by the runtime or manual runner.';

CREATE TABLE public.seed_metadata (
    id bigint NOT NULL,
    run_at timestamp with time zone DEFAULT now() NOT NULL,
    profile text,
    mode text NOT NULL,
    app_env text,
    user_count integer,
    module_count integer,
    files_checksum text,
    app_version text
);

CREATE TABLE public.seed_runs (
    name text NOT NULL,
    checksum text NOT NULL,
    status text NOT NULL,
    row_count bigint DEFAULT 0 NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    last_run_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT seed_runs_status_check CHECK ((status = ANY (ARRAY['applied'::text, 'skipped'::text])))
);

CREATE TABLE public.suite_fk_archive (
    table_name text NOT NULL,
    constraint_name text NOT NULL,
    ref_table text NOT NULL,
    definition text NOT NULL,
    decoupled_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT suite_fk_archive_definition_check CHECK ((definition ~~ 'FOREIGN KEY%'::text))
);

CREATE SEQUENCE public.seed_metadata_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.seed_metadata_id_seq OWNED BY public.seed_metadata.id;

ALTER TABLE ONLY public.seed_metadata ALTER COLUMN id SET DEFAULT nextval('public.seed_metadata_id_seq'::regclass);

ALTER TABLE ONLY public.seed_metadata
    ADD CONSTRAINT seed_metadata_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.seed_runs
    ADD CONSTRAINT seed_runs_pkey PRIMARY KEY (name);

ALTER TABLE ONLY public.suite_fk_archive
    ADD CONSTRAINT suite_fk_archive_pkey PRIMARY KEY (table_name, constraint_name);

CREATE FUNCTION public.acquire_migration_lock() RETURNS boolean
    LANGUAGE plpgsql
    AS $$
BEGIN
  RETURN pg_try_advisory_lock(42424242);
END;
$$;

CREATE FUNCTION public.add_col_if_missing(tbl text, col text, ddl text) RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name = tbl AND column_name = col
	) THEN
		EXECUTE format('ALTER TABLE %I ADD COLUMN %I %s', tbl, col, ddl);
	END IF;
END;
$$;

CREATE FUNCTION public.release_migration_lock() RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
  PERFORM pg_advisory_unlock(42424242);
END;
$$;

CREATE FUNCTION public.set_row_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.touch_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;

CREATE FUNCTION public.update_updated_at_column() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

COMMENT ON TABLE public.seed_runs IS 'Latest execution outcome for each canonical bootstrap seed.';

