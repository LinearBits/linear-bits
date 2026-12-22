-- Payroll cost in the period it belongs to, and pay paid out in parts.
-- payroll_runs.accrual_date is the day a run's cost is booked on: its pay date
-- kept inside the pay period. NULL is a run from before this column, booked on
-- its pay date. payroll_payments are the payouts of a run (some or all of its
-- payslips, from one account) and the ones that came back.

DO $erp$
BEGIN
    ALTER TABLE payroll_runs ADD COLUMN IF NOT EXISTS accrual_date date;
    ALTER TABLE payroll_runs DROP CONSTRAINT IF EXISTS payroll_runs_status_check;
    ALTER TABLE payroll_runs ADD CONSTRAINT payroll_runs_status_check
        CHECK (status IN ('processing', 'calculated', 'approved', 'partially_paid', 'paid', 'error', 'cancelled'));
END
$erp$;

CREATE TABLE IF NOT EXISTS payroll_payments (
    id text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    payroll_run_id text NOT NULL,
    kind text NOT NULL,
    method text NOT NULL,
    amount numeric(16,4) NOT NULL,
    payment_date date NOT NULL,
    payment_account_id text NOT NULL,
    reference text,
    payslip_count integer NOT NULL,
    journal_id text,
    returns_payment_id text,
    payslip_id text,
    reason text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT payroll_payments_kind_check CHECK (kind IN ('payment', 'return')),
    CONSTRAINT payroll_payments_method_check CHECK (method IN ('bank', 'cash', 'other')),
    CONSTRAINT payroll_payments_amount_check CHECK (amount > 0),
    CONSTRAINT payroll_payments_count_check CHECK (payslip_count > 0),
    CONSTRAINT payroll_payments_return_check CHECK (CASE kind
        WHEN 'return' THEN payslip_id IS NOT NULL AND btrim(COALESCE(reason, '')) <> ''
        ELSE payslip_id IS NULL AND returns_payment_id IS NULL END),
    CONSTRAINT payroll_payments_run_scope_fkey FOREIGN KEY (tenant_id, company_id, payroll_run_id)
        REFERENCES payroll_runs (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT payroll_payments_payslip_scope_fkey FOREIGN KEY (tenant_id, company_id, payslip_id)
        REFERENCES payslips (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS payroll_payments_owner_scope_uidx
    ON payroll_payments (tenant_id, company_id, id);
CREATE INDEX IF NOT EXISTS payroll_payments_run_idx
    ON payroll_payments (tenant_id, company_id, payroll_run_id);
CREATE INDEX IF NOT EXISTS payroll_payments_payslip_idx
    ON payroll_payments (tenant_id, company_id, payslip_id) WHERE payslip_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payroll_payments_returns_idx
    ON payroll_payments (tenant_id, company_id, returns_payment_id) WHERE returns_payment_id IS NOT NULL;

DO $erp$
BEGIN
    ALTER TABLE payroll_payments DROP CONSTRAINT IF EXISTS payroll_payments_returns_scope_fkey;
    ALTER TABLE payroll_payments ADD CONSTRAINT payroll_payments_returns_scope_fkey
        FOREIGN KEY (tenant_id, company_id, returns_payment_id)
        REFERENCES payroll_payments (tenant_id, company_id, id) ON DELETE CASCADE;

    -- The payment that settled a payslip, and the day it was paid. NULL on a
    -- paid payslip is one paid with its whole run before this table.
    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS payroll_payment_id text;
    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS paid_on date;
    ALTER TABLE payslips DROP CONSTRAINT IF EXISTS payslips_payment_scope_fkey;
    ALTER TABLE payslips ADD CONSTRAINT payslips_payment_scope_fkey
        FOREIGN KEY (tenant_id, company_id, payroll_payment_id)
        REFERENCES payroll_payments (tenant_id, company_id, id) ON DELETE SET NULL (payroll_payment_id);
    CREATE INDEX IF NOT EXISTS payslips_payment_idx
        ON payslips (tenant_id, company_id, payroll_payment_id) WHERE payroll_payment_id IS NOT NULL;
END
$erp$;

ALTER TABLE payroll_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_payments FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'payroll_payments' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON payroll_payments
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
