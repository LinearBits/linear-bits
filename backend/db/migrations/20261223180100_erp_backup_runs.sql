-- Migration: 20261223180100_erp_backup_runs.sql
--
-- How each backup of this database ended. The backup itself runs outside the
-- app (the shop's nightly backup, self-host.sh, the hosted backup job), so
-- nobody was told when it stopped. Each one now writes a row here, and the app
-- warns when the newest good one is too old.
--
-- The rows belong to the server, not to a workspace, so there is no tenant_id.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS backup_runs (
    id          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    source      text NOT NULL,
    started_at  timestamptz NOT NULL,
    finished_at timestamptz NOT NULL,
    ok          boolean NOT NULL,
    read_back   boolean NOT NULL DEFAULT false,
    size_bytes  bigint NOT NULL DEFAULT 0,
    location    text,
    error       text,
    CONSTRAINT backup_runs_source_check CHECK (source IN ('nightly', 'manual', 'hosted')),
    CONSTRAINT backup_runs_size_bytes_check CHECK (size_bytes >= 0)
);

CREATE INDEX IF NOT EXISTS backup_runs_finished_idx ON backup_runs (finished_at DESC);
