-- Migration: 20261223070300_erp_import_runs.sql
--
-- An import ran in the browser: closing the tab ended it halfway, and nothing
-- could take it back. This migration lets the server run it.
--
-- 1. import_rows: the rows of one import. A row is stored before the import
--    starts, so the run goes on from the first row that is not done. Once it is
--    done, what is left is the record it made or changed, with the values
--    written and the values they replaced, which is what an undo needs. The rows
--    go when the time to undo is over.
-- 2. import_histories gets what the server needs to run and undo an import.
--    entity is set only on those the server runs: one from an older web page
--    has none, and cannot be undone.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    ALTER TABLE import_histories
        ADD COLUMN IF NOT EXISTS entity          text,
        ADD COLUMN IF NOT EXISTS on_match        text,
        ADD COLUMN IF NOT EXISTS match_field     text,
        ADD COLUMN IF NOT EXISTS request_key     text,
        ADD COLUMN IF NOT EXISTS started_by_id   text,
        ADD COLUMN IF NOT EXISTS updated_records integer,
        ADD COLUMN IF NOT EXISTS skipped_records integer,
        ADD COLUMN IF NOT EXISTS attempts        integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS last_run_at     timestamptz,
        ADD COLUMN IF NOT EXISTS undo_until      timestamptz,
        ADD COLUMN IF NOT EXISTS undone_by_id    text,
        ADD COLUMN IF NOT EXISTS undone_at       timestamptz,
        ADD COLUMN IF NOT EXISTS undone_records  integer,
        ADD COLUMN IF NOT EXISTS kept_records    integer;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'import_histories_on_match_check' AND conrelid = 'import_histories'::regclass) THEN
        ALTER TABLE import_histories ADD CONSTRAINT import_histories_on_match_check
            CHECK (on_match IS NULL OR on_match IN ('add', 'skip', 'update'));
    END IF;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_import_histories_request_key
        ON import_histories (tenant_id, company_id, request_key) WHERE request_key IS NOT NULL;
    -- What the job has to look at: imports to run or to undo, drafts nobody
    -- started and rows kept for an undo.
    CREATE INDEX IF NOT EXISTS idx_import_histories_due
        ON import_histories (last_run_at NULLS FIRST, id)
        WHERE entity IS NOT NULL AND status IN ('pending', 'in_progress', 'rolling_back');
    CREATE INDEX IF NOT EXISTS idx_import_histories_draft
        ON import_histories (created_at) WHERE entity IS NOT NULL AND status = 'draft';
    CREATE INDEX IF NOT EXISTS idx_import_histories_undo_until
        ON import_histories (undo_until) WHERE undo_until IS NOT NULL;
END
$$;

CREATE TABLE IF NOT EXISTS import_rows (
    id          uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id   uuid NOT NULL,
    company_id  text NOT NULL,
    import_id   text NOT NULL,
    line        integer NOT NULL,
    status      text NOT NULL DEFAULT 'new',
    data        jsonb NOT NULL DEFAULT '{}'::jsonb,
    record_id   text,
    before      jsonb,
    after       jsonb,
    message     text,
    done_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT import_rows_line_check CHECK (line > 0),
    CONSTRAINT import_rows_status_check CHECK (status IN ('new', 'to_create', 'to_update', 'created', 'updated', 'skipped', 'refused', 'undone', 'kept')),
    CONSTRAINT import_rows_record_check CHECK (record_id IS NOT NULL OR status NOT IN ('created', 'updated', 'undone', 'kept')),
    CONSTRAINT import_rows_company_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT import_rows_import_fkey FOREIGN KEY (import_id) REFERENCES import_histories (id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_import_rows_line ON import_rows (import_id, line);
CREATE INDEX IF NOT EXISTS idx_import_rows_status ON import_rows (import_id, status, line);
CREATE INDEX IF NOT EXISTS idx_import_rows_company ON import_rows (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS idx_import_rows_record ON import_rows (tenant_id, record_id) WHERE record_id IS NOT NULL;

ALTER TABLE import_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_rows FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON import_rows;
CREATE POLICY tenant_isolation ON import_rows
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
