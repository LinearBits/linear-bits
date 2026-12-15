-- Migration: 20261215061639_erp_subscription_revenue_recognition.sql
--
-- Revenue recognition per subscription plan. A plan books its renewals'
-- revenue on the invoice date (revenue_recognition 'immediate', every plan
-- until it opts in) or spreads it over the billed period ('deferred').
--
-- A deferred sales invoice names the service period it bills
-- (service_period_start .. service_period_end, inclusive). Its journal credits
-- the deferred revenue posting account instead of sales revenue, and
-- revenue_schedule_lines spreads its net (pre-tax) amount, in the company
-- currency, over the period's months: one row per month, recognised on the
-- month's last day by a journal that moves it from deferred revenue to the
-- revenue account the invoice would otherwise have used. A credit note against
-- the invoice takes its share of what is still deferred off the months still
-- to come (rows of source_type credit_note, negative). Voiding the invoice or
-- the credit note cancels its rows still pending and reverses those already
-- recognised.
--
-- Every company with a posting profile (it maps sales_revenue) gets the
-- standard Unearned Revenue account, 2300, where it has no account of that
-- code, and code 2300 mapped to the new deferred_revenue posting account when
-- it is a liability account, as loading the standard chart gives a new
-- company. A company whose 2300 is something else picks its account in
-- Settings, Finance, Default accounts before a deferred invoice can post.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves revenue_schedule_lines to the
-- finance schema. Changes to existing tables run inside DO blocks because
-- sqlc cannot resolve an unqualified suite table (see docs/DATABASE.md).

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file), and on a new database the
-- database default is not in effect yet: name every schema this file needs.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS revenue_recognition text DEFAULT 'immediate' NOT NULL;
    ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_revenue_recognition_check;
    ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_revenue_recognition_check
        CHECK (revenue_recognition IN ('immediate', 'deferred'));

    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS revenue_recognition text;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_period_start date;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_period_end date;
    ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_revenue_recognition_chk;
    ALTER TABLE invoices ADD CONSTRAINT invoices_revenue_recognition_chk CHECK (
        (revenue_recognition IS NULL OR revenue_recognition IN ('immediate', 'deferred'))
        AND ((service_period_start IS NULL) = (service_period_end IS NULL))
        AND (service_period_start IS NULL OR service_period_start <= service_period_end)
        AND (revenue_recognition IS DISTINCT FROM 'deferred'
             OR (invoice_type = 'sales' AND service_period_start IS NOT NULL))
    );
END
$erp$;

CREATE TABLE IF NOT EXISTS revenue_schedule_lines (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    invoice_id text NOT NULL,
    source_type text NOT NULL,
    source_id text NOT NULL,
    line_no integer NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    recognition_date date NOT NULL,
    amount numeric(19,4) NOT NULL,
    revenue_account_id text NOT NULL,
    deferred_account_id text NOT NULL,
    status text DEFAULT 'pending' NOT NULL,
    journal_id text,
    recognized_at timestamptz,
    reversal_journal_id text,
    closed_at timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT revenue_schedule_lines_amount_check CHECK (amount <> 0),
    CONSTRAINT revenue_schedule_lines_period_check CHECK (period_start <= period_end),
    CONSTRAINT revenue_schedule_lines_source_type_check CHECK (source_type IN ('invoice', 'credit_note')),
    CONSTRAINT revenue_schedule_lines_status_check CHECK (status IN ('pending', 'recognized', 'cancelled', 'reversed')),
    CONSTRAINT revenue_schedule_lines_posting_check CHECK (
        (status IN ('recognized', 'reversed')) = (journal_id IS NOT NULL)
        AND (status = 'reversed') = (reversal_journal_id IS NOT NULL)
        AND (status IN ('cancelled', 'reversed')) = (closed_at IS NOT NULL)
    ),
    CONSTRAINT revenue_schedule_lines_source_line_key UNIQUE (tenant_id, company_id, source_type, source_id, line_no),
    CONSTRAINT revenue_schedule_lines_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES invoices (id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

-- The recognition job's scan: pending rows due by a day, across companies.
CREATE INDEX IF NOT EXISTS revenue_schedule_lines_due_idx
    ON revenue_schedule_lines (recognition_date, tenant_id, company_id)
    WHERE status = 'pending';
-- An invoice's schedule (its void, its credit notes, its view).
CREATE INDEX IF NOT EXISTS revenue_schedule_lines_invoice_id_idx
    ON revenue_schedule_lines (invoice_id);

ALTER TABLE revenue_schedule_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE revenue_schedule_lines FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'revenue_schedule_lines' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON revenue_schedule_lines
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
    SELECT gen_random_uuid()::text, p.tenant_id, p.company_id, '2300',
           CASE WHEN l.account_name LIKE '% - %'
                THEN 'إيرادات مقدمة - Unearned Revenue'
                ELSE 'Unearned Revenue' END,
           'liability', 'current_liability', false, true, 'Standard liability account'
    FROM posting_accounts p
    JOIN chart_of_accounts l
      ON l.tenant_id = p.tenant_id AND l.company_id = p.company_id AND l.id = p.account_id
    WHERE p.symbol = 'sales_revenue'
      AND NOT EXISTS (
          SELECT 1 FROM chart_of_accounts c
          WHERE c.tenant_id = p.tenant_id AND c.company_id = p.company_id
            AND c.account_code = '2300' AND c.deleted_at IS NULL);

    INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
    SELECT c.tenant_id, c.company_id, 'deferred_revenue', c.id
    FROM chart_of_accounts c
    JOIN posting_accounts p
      ON p.tenant_id = c.tenant_id AND p.company_id = c.company_id AND p.symbol = 'sales_revenue'
    WHERE c.account_code = '2300' AND c.deleted_at IS NULL AND c.account_type = 'liability'
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
END
$erp$;
