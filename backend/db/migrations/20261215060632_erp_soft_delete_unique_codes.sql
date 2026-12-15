-- Migration: 20261215060632_erp_soft_delete_unique_codes.sql
-- Created by `npm run new-migration -- erp_soft_delete_unique_codes`
--
-- Three business codes on soft-deletable tables were unique over deleted rows
-- too, so a deleted event's code, a deleted session's code or a deleted
-- employee's badge could never be used again although every lookup skips
-- deleted rows. They are now unique among live rows. Each new index covers a
-- subset of the rows the old one did, so building it cannot fail; the names
-- stay, as the API maps them to its conflict messages.
--
-- The other unique keys on soft-deletable tables that still cover deleted rows
-- do so on purpose: idempotency and dedupe keys, tokens, audit sequence
-- numbers, ON CONFLICT targets, version history and payslips per payroll run.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside a DO block that
-- sqlc does not read.

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file), and on a new database the
-- database default is not in effect yet: name every schema this file needs.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
DECLARE
    k record;
    idx_schema text;
BEGIN
    FOR k IN
        SELECT * FROM (VALUES
            ('employees', 'idx_employees_badge_id_company_active',
             'CREATE UNIQUE INDEX idx_employees_badge_id_company_active ON employees (tenant_id, company_id, badge_id)
                WHERE badge_id IS NOT NULL AND badge_id <> '''' AND company_id IS NOT NULL AND deleted_at IS NULL'),
            ('events', 'idx_events_company_code_unique',
             'CREATE UNIQUE INDEX idx_events_company_code_unique ON events (tenant_id, company_id, upper(btrim(event_code)))
                WHERE event_code IS NOT NULL AND btrim(event_code) <> '''' AND deleted_at IS NULL'),
            ('event_sessions', 'idx_event_sessions_event_code_unique',
             'CREATE UNIQUE INDEX idx_event_sessions_event_code_unique ON event_sessions (tenant_id, company_id, event_id, upper(btrim(session_code)))
                WHERE session_code IS NOT NULL AND btrim(session_code) <> '''' AND deleted_at IS NULL')
        ) AS v(tbl, name, def)
    LOOP
        SELECT n.nspname INTO idx_schema
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.oid = to_regclass(k.tbl);

        IF EXISTS (
            SELECT 1
            FROM pg_index i
            JOIN pg_class c ON c.oid = i.indexrelid
            WHERE i.indrelid = to_regclass(k.tbl)
              AND c.relname = k.name
              AND COALESCE(pg_get_expr(i.indpred, i.indrelid), '') NOT LIKE '%deleted_at IS NULL%'
        ) THEN
            EXECUTE format('DROP INDEX %I.%I', idx_schema, k.name);
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
            WHERE i.indrelid = to_regclass(k.tbl) AND c.relname = k.name
        ) THEN
            EXECUTE k.def;
        END IF;
    END LOOP;
END
$erp$;
