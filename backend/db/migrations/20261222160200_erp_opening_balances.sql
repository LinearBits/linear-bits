-- Migration: 20261222160200_erp_opening_balances.sql
--
-- What a company brings in from its old books on its cutover date: the trial
-- balance and the open customer invoices and supplier bills behind its
-- receivables and payables. A company has one set that is a draft or posted;
-- a reversed set is kept, and its figures go into a new draft. A discarded one
-- is a draft that was given up. lines and
-- documents hold the set as typed or read from a file, also after it posted,
-- when the documents are invoices of their own.
--
-- invoices.is_opening marks those invoices and bills. They post their open
-- amount between the receivable or payable account and opening balance
-- equity, so they carry no revenue, expense or tax, and the tax summary
-- leaves them out. opening_balance_id names their set.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves opening_balances to the finance
-- schema. Changes to existing tables run inside DO blocks because sqlc cannot
-- resolve an unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS opening_balances (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    cutover_date date NOT NULL,
    status text DEFAULT 'draft' NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    lines jsonb DEFAULT '[]'::jsonb NOT NULL,
    documents jsonb DEFAULT '[]'::jsonb NOT NULL,
    journal_id text,
    posted_at timestamptz,
    posted_by_id text,
    reversal_journal_id text,
    reversed_at timestamptz,
    reversed_by_id text,
    reverse_reason text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT opening_balances_status_check CHECK (status IN ('draft', 'discarded', 'posted', 'reversed')),
    CONSTRAINT opening_balances_lines_check CHECK (jsonb_typeof(lines) = 'array' AND jsonb_typeof(documents) = 'array'),
    CONSTRAINT opening_balances_posted_check CHECK ((status IN ('draft', 'discarded')) = (posted_at IS NULL)),
    CONSTRAINT opening_balances_reversed_check CHECK ((status = 'reversed') = (reversed_at IS NOT NULL)),
    CONSTRAINT opening_balances_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT opening_balances_journal_fkey FOREIGN KEY (tenant_id, company_id, journal_id)
        REFERENCES journals (tenant_id, company_id, id),
    CONSTRAINT opening_balances_reversal_journal_fkey FOREIGN KEY (tenant_id, company_id, reversal_journal_id)
        REFERENCES journals (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS opening_balances_one_live_per_company_uidx
    ON opening_balances (tenant_id, company_id) WHERE status IN ('draft', 'posted');
CREATE INDEX IF NOT EXISTS opening_balances_journal_id_idx
    ON opening_balances (journal_id) WHERE journal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS opening_balances_reversal_journal_id_idx
    ON opening_balances (reversal_journal_id) WHERE reversal_journal_id IS NOT NULL;

ALTER TABLE opening_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE opening_balances FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'opening_balances' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON opening_balances
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

DO $erp$
BEGIN
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS is_opening boolean DEFAULT false NOT NULL;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS opening_balance_id text;

    ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_opening_chk;
    ALTER TABLE invoices ADD CONSTRAINT invoices_opening_chk
        CHECK (is_opening = (opening_balance_id IS NOT NULL));
    ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_opening_balance_fkey;
    ALTER TABLE invoices ADD CONSTRAINT invoices_opening_balance_fkey
        FOREIGN KEY (tenant_id, company_id, opening_balance_id)
        REFERENCES opening_balances (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS invoices_opening_balance_id_idx
        ON invoices (tenant_id, company_id, opening_balance_id) WHERE opening_balance_id IS NOT NULL;
END
$erp$;
