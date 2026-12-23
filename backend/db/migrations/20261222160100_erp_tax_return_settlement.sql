-- Migration: 20261222160100_erp_tax_return_settlement.sql
--
-- Filing a tax return books what it declares: the output and input tax move
-- off their accounts to the tax_settlement posting account (code 2210), which
-- then holds what the company owes the tax authority, or is owed by it, until
-- tax_payments records the money. A return is Paid when its payments reach the
-- amount due: the status check keeps draft, submitted and approved, and the
-- payment state is read from amount_paid and paid_at.
--
-- output_tax_due and input_tax_due are what the return declares: the period's
-- own tax (tax_collected, tax_paid) plus the adjustment columns, tax posted
-- into an earlier filed period after that return was filed. They are empty on
-- returns filed before this migration, which keep their figures, have no
-- settlement and never enter an adjustment.
--
-- Every company with a sales tax posting account gets account 2210 where it
-- has no account of that code, mapped to the new tax_settlement symbol. A
-- company that already had a 2210 made it for something else (the standard
-- chart had none), so it picks its account in Settings, Finance, Default
-- accounts before it files a return.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves tax_payments to the finance
-- schema. Changes to existing tables run inside DO blocks because sqlc cannot
-- resolve an unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS adjustment_output_tax numeric(19,4) DEFAULT 0 NOT NULL;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS adjustment_input_tax numeric(19,4) DEFAULT 0 NOT NULL;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS output_tax_due numeric(19,4);
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS input_tax_due numeric(19,4);
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS amount_due numeric(19,4);
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS amount_paid numeric(19,4) DEFAULT 0 NOT NULL;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS due_date date;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS paid_at timestamptz;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS settlement_journal_id text;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS settlement_account_id text;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS settlement_date date;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS times_filed integer DEFAULT 0 NOT NULL;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS submitted_by_id text;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS approved_at timestamptz;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS approved_by_id text;
    ALTER TABLE tax_reports ADD COLUMN IF NOT EXISTS reopen_reason text;

    ALTER TABLE tax_reports DROP CONSTRAINT IF EXISTS tax_reports_settlement_chk;
    ALTER TABLE tax_reports ADD CONSTRAINT tax_reports_settlement_chk CHECK (
        amount_paid >= 0
        AND amount_paid <= abs(COALESCE(amount_due, 0))
        AND (submitted_at IS NULL OR amount_due IS NOT NULL)
        AND (amount_paid = 0 OR submitted_at IS NOT NULL)
        AND (settlement_journal_id IS NULL OR settlement_account_id IS NOT NULL)
    );
    ALTER TABLE tax_reports DROP CONSTRAINT IF EXISTS tax_reports_settlement_journal_fkey;
    ALTER TABLE tax_reports ADD CONSTRAINT tax_reports_settlement_journal_fkey
        FOREIGN KEY (tenant_id, company_id, settlement_journal_id) REFERENCES journals (tenant_id, company_id, id);
    ALTER TABLE tax_reports DROP CONSTRAINT IF EXISTS tax_reports_settlement_account_fkey;
    ALTER TABLE tax_reports ADD CONSTRAINT tax_reports_settlement_account_fkey
        FOREIGN KEY (tenant_id, company_id, settlement_account_id) REFERENCES chart_of_accounts (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS tax_reports_settlement_journal_id_idx
        ON tax_reports (settlement_journal_id) WHERE settlement_journal_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS tax_reports_settlement_account_id_idx
        ON tax_reports (settlement_account_id) WHERE settlement_account_id IS NOT NULL;
END
$erp$;

-- Money paid to, or refunded by, the tax authority against a filed return.
CREATE TABLE IF NOT EXISTS tax_payments (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    tax_report_id text NOT NULL,
    direction text NOT NULL,
    amount numeric(19,4) NOT NULL,
    payment_date date NOT NULL,
    payment_account_id text NOT NULL,
    reference text NOT NULL,
    status text DEFAULT 'posted' NOT NULL,
    journal_id text NOT NULL,
    reversal_journal_id text,
    reversed_at timestamptz,
    reversed_by_id text,
    reverse_reason text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT tax_payments_amount_check CHECK (amount > 0),
    CONSTRAINT tax_payments_direction_check CHECK (direction IN ('payment', 'refund')),
    CONSTRAINT tax_payments_reference_check CHECK (btrim(reference) <> ''),
    CONSTRAINT tax_payments_status_check CHECK (status IN ('posted', 'reversed')),
    CONSTRAINT tax_payments_reversal_check CHECK (
        (status = 'reversed') = (reversal_journal_id IS NOT NULL)
        AND (status = 'reversed') = (reversed_at IS NOT NULL)
    ),
    CONSTRAINT tax_payments_tax_report_id_fkey FOREIGN KEY (tax_report_id) REFERENCES tax_reports (id),
    CONSTRAINT tax_payments_payment_account_fkey FOREIGN KEY (tenant_id, company_id, payment_account_id)
        REFERENCES chart_of_accounts (tenant_id, company_id, id),
    CONSTRAINT tax_payments_journal_fkey FOREIGN KEY (tenant_id, company_id, journal_id)
        REFERENCES journals (tenant_id, company_id, id),
    CONSTRAINT tax_payments_reversal_journal_fkey FOREIGN KEY (tenant_id, company_id, reversal_journal_id)
        REFERENCES journals (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS tax_payments_tax_report_id_idx ON tax_payments (tax_report_id);
CREATE INDEX IF NOT EXISTS tax_payments_company_date_idx ON tax_payments (tenant_id, company_id, payment_date);
CREATE INDEX IF NOT EXISTS tax_payments_payment_account_id_idx ON tax_payments (payment_account_id);
CREATE INDEX IF NOT EXISTS tax_payments_journal_id_idx ON tax_payments (journal_id);
CREATE INDEX IF NOT EXISTS tax_payments_reversal_journal_id_idx
    ON tax_payments (reversal_journal_id) WHERE reversal_journal_id IS NOT NULL;

ALTER TABLE tax_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_payments FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'tax_payments' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON tax_payments
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

-- Migrations run as an owner that bypasses row-level security.
DO $erp$
BEGIN
    INSERT INTO chart_of_accounts (
        id, tenant_id, company_id, account_code, account_name, account_type,
        account_subtype, is_system_account, is_active, description
    )
    SELECT gen_random_uuid()::text, p.tenant_id, p.company_id, '2210',
           CASE WHEN l.account_name LIKE '% - %'
                THEN 'ضريبة مستحقة عن الإقرارات المقدمة - Tax Due on Filed Returns'
                ELSE 'Tax Due on Filed Returns' END,
           'liability', 'tax_settlement', true, true, 'Standard liability account'
    FROM posting_accounts p
    JOIN chart_of_accounts l
      ON l.tenant_id = p.tenant_id AND l.company_id = p.company_id AND l.id = p.account_id
    WHERE p.symbol = 'sales_tax_payable'
      AND NOT EXISTS (
          SELECT 1 FROM chart_of_accounts c
          WHERE c.tenant_id = p.tenant_id AND c.company_id = p.company_id
            AND c.account_code = '2210' AND c.deleted_at IS NULL);

    INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
    SELECT c.tenant_id, c.company_id, 'tax_settlement', c.id
    FROM chart_of_accounts c
    JOIN posting_accounts p
      ON p.tenant_id = c.tenant_id AND p.company_id = c.company_id AND p.symbol = 'sales_tax_payable'
    WHERE c.account_code = '2210' AND c.deleted_at IS NULL AND c.account_type = 'liability'
      AND c.account_subtype = 'tax_settlement'
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
END
$erp$;
