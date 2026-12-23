-- Migration: 20261222150200_erp_bank_statement_matches.sql
--
-- bank_statement_matches holds every posted ledger line a bank statement line
-- is matched to: one transfer for several receipts, or a receipt and the fee
-- the bank kept. The amounts of a statement line's rows add up to it. A row
-- with is_difference is the bank side of the journal the match itself posted
-- (a fee, interest); removing the match reverses that journal.
--
-- bank_statement_lines.ledger_id stays the first of them, and stays what says
-- a statement line is matched, so the release before this one keeps working.
--
-- card_settlement_lines are the card clearing lines (card sales, refunds) a
-- card processor's payout settled. The payout is a fund_transfers row of kind
-- card_settlement; voiding it removes its rows here, so the sales can be
-- settled again.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new ones to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bank_statement_lines_scope_key' AND conrelid = 'bank_statement_lines'::regclass
    ) THEN
        ALTER TABLE bank_statement_lines
            ADD CONSTRAINT bank_statement_lines_scope_key UNIQUE (tenant_id, company_id, id);
    END IF;
END
$erp$;

CREATE TABLE IF NOT EXISTS bank_statement_matches (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    statement_line_id text NOT NULL,
    ledger_id text NOT NULL,
    is_difference boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    created_by text,
    CONSTRAINT bank_statement_matches_ledger_key UNIQUE (tenant_id, company_id, ledger_id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT bank_statement_matches_line_fkey FOREIGN KEY (tenant_id, company_id, statement_line_id)
        REFERENCES bank_statement_lines (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT bank_statement_matches_ledger_fkey FOREIGN KEY (tenant_id, company_id, ledger_id)
        REFERENCES transaction_ledgers (tenant_id, company_id, id)
);
CREATE INDEX IF NOT EXISTS bank_statement_matches_line_idx
    ON bank_statement_matches (tenant_id, company_id, statement_line_id);

CREATE TABLE IF NOT EXISTS card_settlement_lines (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    transfer_id text NOT NULL,
    ledger_id text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT card_settlement_lines_ledger_key UNIQUE (tenant_id, company_id, ledger_id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT card_settlement_lines_transfer_fkey FOREIGN KEY (tenant_id, company_id, transfer_id)
        REFERENCES fund_transfers (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT card_settlement_lines_ledger_fkey FOREIGN KEY (tenant_id, company_id, ledger_id)
        REFERENCES transaction_ledgers (tenant_id, company_id, id)
);
CREATE INDEX IF NOT EXISTS card_settlement_lines_transfer_idx
    ON card_settlement_lines (tenant_id, company_id, transfer_id);

ALTER TABLE bank_statement_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_statement_matches FORCE ROW LEVEL SECURITY;
ALTER TABLE card_settlement_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_settlement_lines FORCE ROW LEVEL SECURITY;
DO $erp$
DECLARE
    target text;
BEGIN
    FOREACH target IN ARRAY ARRAY['bank_statement_matches', 'card_settlement_lines'] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE tablename = target AND policyname = 'tenant_isolation'
        ) THEN
            EXECUTE format('CREATE POLICY tenant_isolation ON %I
                USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', target);
        END IF;
    END LOOP;
END
$erp$;

DO $erp$
BEGIN
    INSERT INTO bank_statement_matches (tenant_id, company_id, statement_line_id, ledger_id, created_at, created_by)
    SELECT b.tenant_id, b.company_id, b.id, b.ledger_id, b.matched_at, b.matched_by
    FROM bank_statement_lines b
    JOIN transaction_ledgers l
      ON l.tenant_id = b.tenant_id AND l.company_id = b.company_id AND l.id = b.ledger_id
    WHERE b.ledger_id IS NOT NULL
    ON CONFLICT DO NOTHING;
END
$erp$;
