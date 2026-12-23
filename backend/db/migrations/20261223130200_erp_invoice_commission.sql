-- Migration: 20261223130200_erp_invoice_commission.sql
--
-- Commission on invoices. A commission rule says when an invoice earns:
-- 'issued', 'paid' (in full), or nothing (NULL: invoices earn nothing by it,
-- as before this migration). An entry of an invoice names it, the credit note
-- that took commission back, and what it was earned by. event_key is the one
-- happening an entry stands for (an invoice, a credit note against it), so a
-- repeated event cannot write it twice. earned_date is the company's day an
-- entry was earned or taken back; NULL on older entries, which count from the
-- day they were written.
--
-- The changes run inside a DO block because sqlc cannot resolve an unqualified
-- suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE commission_rules ADD COLUMN IF NOT EXISTS earn_on text;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('commission_rules') AND conname = 'commission_rules_earn_on_check'
    ) THEN
        ALTER TABLE commission_rules ADD CONSTRAINT commission_rules_earn_on_check
            CHECK (earn_on IS NULL OR earn_on IN ('issued', 'paid'));
    END IF;

    ALTER TABLE commission_entries
        ADD COLUMN IF NOT EXISTS invoice_id text,
        ADD COLUMN IF NOT EXISTS credit_note_id text,
        ADD COLUMN IF NOT EXISTS earn_on text,
        ADD COLUMN IF NOT EXISTS earned_date date,
        ADD COLUMN IF NOT EXISTS event_key text;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('commission_entries') AND conname = 'commission_entries_invoice_check'
    ) THEN
        ALTER TABLE commission_entries ADD CONSTRAINT commission_entries_invoice_check CHECK (
            (earn_on IS NULL OR earn_on IN ('issued', 'paid'))
            AND (invoice_id IS NULL OR sale_id IS NULL)
            AND (entry_type IS DISTINCT FROM 'invoice' OR (invoice_id IS NOT NULL AND earn_on IS NOT NULL AND event_key IS NOT NULL))
            AND (entry_type IS DISTINCT FROM 'credit_clawback' OR (invoice_id IS NOT NULL AND credit_note_id IS NOT NULL AND event_key IS NOT NULL)));
    END IF;
    ALTER TABLE commission_entries DROP CONSTRAINT IF EXISTS commission_entries_invoice_scope_fkey;
    ALTER TABLE commission_entries ADD CONSTRAINT commission_entries_invoice_scope_fkey
        FOREIGN KEY (tenant_id, company_id, invoice_id) REFERENCES invoices (tenant_id, company_id, id);
    ALTER TABLE commission_entries DROP CONSTRAINT IF EXISTS commission_entries_credit_note_scope_fkey;
    ALTER TABLE commission_entries ADD CONSTRAINT commission_entries_credit_note_scope_fkey
        FOREIGN KEY (tenant_id, company_id, credit_note_id) REFERENCES invoices (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS commission_entries_invoice_id_idx
        ON commission_entries (invoice_id) WHERE invoice_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS commission_entries_credit_note_id_idx
        ON commission_entries (credit_note_id) WHERE credit_note_id IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS commission_entries_event_key_uidx
        ON commission_entries (tenant_id, company_id, event_key) WHERE event_key IS NOT NULL;
END
$erp$;
