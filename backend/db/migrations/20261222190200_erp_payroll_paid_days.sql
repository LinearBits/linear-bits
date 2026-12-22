-- Paid days off for hourly staff: approved paid leave and, when the company
-- turns it on, public holidays. A row is a day a payslip paid (or later took
-- back), so no run pays it twice. Unpaid leave keeps its own table
-- (payroll_leave_days): every row there is a deduction.

DO $erp$
BEGIN
    -- Runs calculated from here on pay hourly staff their leave. Leave of the
    -- runs before stays as it was paid then.
    ALTER TABLE payroll_runs ADD COLUMN IF NOT EXISTS pays_hourly_leave boolean DEFAULT false NOT NULL;
    -- How the payslip's period was paid: true by the hour, false by a salary.
    -- NULL is a payslip from before this column, or one with pay items only.
    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS is_hourly boolean;
END
$erp$;

CREATE TABLE IF NOT EXISTS payroll_paid_days (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    kind text NOT NULL,
    leave_request_id text,
    paid_day date NOT NULL,
    hours numeric(10,4) NOT NULL,
    amount numeric(14,4) NOT NULL,
    status text DEFAULT 'paid' NOT NULL,
    payroll_run_id text NOT NULL,
    payslip_id text NOT NULL,
    recovered_in_run_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT payroll_paid_days_kind_check CHECK (kind IN ('paid_leave', 'holiday')),
    CONSTRAINT payroll_paid_days_hours_check CHECK (hours > 0 AND hours <= 24),
    CONSTRAINT payroll_paid_days_amount_check CHECK (amount > 0),
    CONSTRAINT payroll_paid_days_status_check CHECK (status IN ('paid', 'recovered')),
    CONSTRAINT payroll_paid_days_recovered_check CHECK ((status = 'recovered') = (recovered_in_run_id IS NOT NULL)),
    CONSTRAINT payroll_paid_days_payslip_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id, payroll_run_id, payslip_id)
        REFERENCES payslips (tenant_id, company_id, employee_id, payroll_run_id, id) ON DELETE CASCADE,
    CONSTRAINT payroll_paid_days_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id)
        REFERENCES employees (tenant_id, company_id, id),
    CONSTRAINT payroll_paid_days_run_scope_fkey FOREIGN KEY (tenant_id, company_id, payroll_run_id)
        REFERENCES payroll_runs (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT payroll_paid_days_recovery_scope_fkey FOREIGN KEY (tenant_id, company_id, recovered_in_run_id)
        REFERENCES payroll_runs (tenant_id, company_id, id),
    CONSTRAINT payroll_paid_days_request_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id, leave_request_id)
        REFERENCES leave_requests (tenant_id, company_id, employee_id, id) ON DELETE SET NULL (leave_request_id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

-- A day is paid once.
CREATE UNIQUE INDEX IF NOT EXISTS payroll_paid_days_day_uidx
    ON payroll_paid_days (tenant_id, company_id, employee_id, paid_day) WHERE status = 'paid';
CREATE INDEX IF NOT EXISTS payroll_paid_days_run_idx
    ON payroll_paid_days (tenant_id, company_id, payroll_run_id);
CREATE INDEX IF NOT EXISTS payroll_paid_days_payslip_idx
    ON payroll_paid_days (tenant_id, company_id, employee_id, payroll_run_id, payslip_id);
CREATE INDEX IF NOT EXISTS payroll_paid_days_recovery_idx
    ON payroll_paid_days (tenant_id, company_id, recovered_in_run_id) WHERE recovered_in_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payroll_paid_days_request_idx
    ON payroll_paid_days (tenant_id, company_id, employee_id, leave_request_id) WHERE leave_request_id IS NOT NULL;

ALTER TABLE payroll_paid_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_paid_days FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'payroll_paid_days' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON payroll_paid_days
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
