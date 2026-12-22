-- Migration: 20261222180100_erp_attendance_clock_source.sql
--
-- Where an attendance record's clock times came from: the person's own clock
-- in the browser (web), a paired till (till, with its register) or a record HR
-- typed or corrected (manual). NULL on records older than this migration.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside a DO block that
-- sqlc does not read.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
DECLARE
    side text;
BEGIN
    ALTER TABLE attendance
        ADD COLUMN IF NOT EXISTS clock_in_source text,
        ADD COLUMN IF NOT EXISTS clock_in_register_id text,
        ADD COLUMN IF NOT EXISTS clock_out_source text,
        ADD COLUMN IF NOT EXISTS clock_out_register_id text;

    CREATE INDEX IF NOT EXISTS attendance_clock_in_register_id_idx
        ON attendance (tenant_id, company_id, clock_in_register_id) WHERE clock_in_register_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS attendance_clock_out_register_id_idx
        ON attendance (tenant_id, company_id, clock_out_register_id) WHERE clock_out_register_id IS NOT NULL;

    FOREACH side IN ARRAY ARRAY['clock_in', 'clock_out'] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass('attendance') AND conname = 'attendance_' || side || '_source_check'
        ) THEN
            EXECUTE format(
                'ALTER TABLE attendance ADD CONSTRAINT %I CHECK (%I IS NULL OR %I IN (''web'', ''till'', ''manual''))',
                'attendance_' || side || '_source_check', side || '_source', side || '_source');
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass('attendance') AND conname = 'attendance_' || side || '_register_scope_fkey'
        ) THEN
            EXECUTE format(
                'ALTER TABLE attendance ADD CONSTRAINT %I FOREIGN KEY (tenant_id, company_id, %I) '
                'REFERENCES registers(tenant_id, company_id, id) ON DELETE SET NULL (%I)',
                'attendance_' || side || '_register_scope_fkey', side || '_register_id', side || '_register_id');
        END IF;
    END LOOP;
END
$erp$;
