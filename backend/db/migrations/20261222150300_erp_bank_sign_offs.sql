-- Migration: 20261222150300_erp_bank_sign_offs.sql
--
-- A bank sign-off is one reconciled statement of a bank, cash or company card
-- account: its opening and closing balance, what the books said that day, and
-- the ledger lines the bank had not shown yet, kept as they were (outstanding).
-- The next one starts the day after the last completed one, from its closing
-- balance. Reopening marks it reopened; signing the statement off again adds a
-- new row.
--
-- earlier_ledger_ids belongs to an account's first sign-off: the ledger lines
-- dated before it started that the bank had not shown either. Every other
-- older line counts as on the bank's opening balance.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS bank_sign_offs (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    account_id text NOT NULL,
    period_start date NOT NULL,
    statement_date date NOT NULL,
    opening_balance numeric(19,4) NOT NULL,
    closing_balance numeric(19,4) NOT NULL,
    statement_total numeric(19,4) NOT NULL,
    statement_lines integer DEFAULT 0 NOT NULL,
    book_balance numeric(19,4) NOT NULL,
    outstanding_total numeric(19,4) NOT NULL,
    outstanding jsonb DEFAULT '[]'::jsonb NOT NULL,
    earlier_ledger_ids text[] DEFAULT '{}'::text[] NOT NULL,
    notes text DEFAULT '' NOT NULL,
    status text DEFAULT 'completed' NOT NULL,
    completed_at timestamptz DEFAULT now() NOT NULL,
    completed_by_id text,
    reopened_at timestamptz,
    reopened_by_id text,
    reopen_reason text DEFAULT '' NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT bank_sign_offs_status_check CHECK (status IN ('completed', 'reopened')),
    CONSTRAINT bank_sign_offs_reopened_check CHECK ((status = 'reopened') = (reopened_at IS NOT NULL)),
    CONSTRAINT bank_sign_offs_period_check CHECK (period_start <= statement_date),
    CONSTRAINT bank_sign_offs_statement_check CHECK (opening_balance + statement_total = closing_balance),
    CONSTRAINT bank_sign_offs_books_check CHECK (closing_balance + outstanding_total = book_balance),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT bank_sign_offs_account_fkey FOREIGN KEY (tenant_id, company_id, account_id)
        REFERENCES chart_of_accounts (tenant_id, company_id, id)
);

-- One completed sign-off per account and period start: two people signing off
-- the same statement leave one.
CREATE UNIQUE INDEX IF NOT EXISTS bank_sign_offs_completed_key
    ON bank_sign_offs (tenant_id, company_id, account_id, period_start) WHERE status = 'completed';
CREATE INDEX IF NOT EXISTS bank_sign_offs_account_idx
    ON bank_sign_offs (tenant_id, company_id, account_id, statement_date DESC);
CREATE INDEX IF NOT EXISTS bank_sign_offs_date_idx
    ON bank_sign_offs (tenant_id, company_id, statement_date DESC, id);

ALTER TABLE bank_sign_offs ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_sign_offs FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'bank_sign_offs' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON bank_sign_offs
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
