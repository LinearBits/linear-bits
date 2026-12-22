-- Migration: 20261222190100_erp_payroll_pay_items.sql
--
-- One-off pay, dated salary components and runs outside the regular payroll.
--
-- payroll_pay_items holds what payroll pays or takes back once: a bonus, a
-- penalty, back pay, a correction of paid hours, a staff loan instalment. An
-- item is approved by someone other than its author, waits until the first run
-- whose period reaches effective_date, and is on exactly one payslip
-- (paid_in_run_id) until that run is cancelled or reversed. source_type and
-- source_id name the record it came from, so the same source line is never
-- written twice; an item split because pay did not cover it keeps its source
-- and names the item it was split from. books_to is where a deduction goes:
-- it lowers payroll cost (expense), is owed to somebody else (withheld), or
-- repays an advance or loan the employee owes (employee_advance).
--
-- salary_components and employee_salary_components get starts_on and ends_on
-- (inclusive, blank = open): payroll pays a component for its days only. An
-- employee may hold the same component again for other dates, so the unique
-- index becomes an exclusion over the dates.
--
-- payroll_runs.run_type: regular (every run until now), off_cycle (approved
-- pay items only) or final (the last pay of employees who left). Only regular
-- runs may not overlap each other.
--
-- payslips.cost_recovered and advance_recovered are the deductions booked to
-- payroll cost and to employee advances instead of deductions payable;
-- one_off_taxable is the part of taxable_pay that came from pay items, which
-- income tax does not spread over the year.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; changes to existing tables run inside DO blocks because sqlc cannot
-- resolve an unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE payroll_runs ADD COLUMN IF NOT EXISTS run_type text DEFAULT 'regular' NOT NULL;
    ALTER TABLE payroll_runs DROP CONSTRAINT IF EXISTS payroll_runs_run_type_check;
    ALTER TABLE payroll_runs ADD CONSTRAINT payroll_runs_run_type_check
        CHECK (run_type IN ('regular', 'off_cycle', 'final'));
    ALTER TABLE payroll_runs DROP CONSTRAINT IF EXISTS payroll_runs_no_overlap;
    ALTER TABLE payroll_runs ADD CONSTRAINT payroll_runs_no_overlap EXCLUDE USING gist (
        tenant_id WITH =, company_id WITH =, daterange(period_start, period_end, '[]') WITH &&
    ) WHERE (run_type = 'regular' AND status NOT IN ('cancelled', 'error') AND deleted_at IS NULL);

    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS cost_recovered numeric(14,4) DEFAULT 0 NOT NULL;
    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS advance_recovered numeric(14,4) DEFAULT 0 NOT NULL;
    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS one_off_taxable numeric(14,4) DEFAULT 0 NOT NULL;
    ALTER TABLE payslips DROP CONSTRAINT IF EXISTS payslips_recovered_check;
    ALTER TABLE payslips ADD CONSTRAINT payslips_recovered_check
        CHECK (cost_recovered >= 0 AND advance_recovered >= 0 AND cost_recovered + advance_recovered <= total_deductions);

    ALTER TABLE salary_components ADD COLUMN IF NOT EXISTS starts_on date;
    ALTER TABLE salary_components ADD COLUMN IF NOT EXISTS ends_on date;
    ALTER TABLE salary_components DROP CONSTRAINT IF EXISTS salary_components_dates_check;
    ALTER TABLE salary_components ADD CONSTRAINT salary_components_dates_check
        CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on);

    ALTER TABLE employee_salary_components ADD COLUMN IF NOT EXISTS starts_on date;
    ALTER TABLE employee_salary_components ADD COLUMN IF NOT EXISTS ends_on date;
    ALTER TABLE employee_salary_components DROP CONSTRAINT IF EXISTS employee_salary_components_dates_check;
    ALTER TABLE employee_salary_components ADD CONSTRAINT employee_salary_components_dates_check
        CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on);
    ALTER TABLE employee_salary_components DROP CONSTRAINT IF EXISTS employee_salary_components_no_overlap;
    ALTER TABLE employee_salary_components ADD CONSTRAINT employee_salary_components_no_overlap EXCLUDE USING gist (
        salary_component_id WITH =, employee_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&
    ) WHERE (deleted_at IS NULL);
    DROP INDEX IF EXISTS idx_employee_salary_components_unique;
    CREATE INDEX IF NOT EXISTS idx_employee_salary_components_component
        ON employee_salary_components (salary_component_id);

    -- Who left in a pay period, for their final pay.
    CREATE INDEX IF NOT EXISTS idx_employees_termination_date
        ON employees (tenant_id, company_id, termination_date) WHERE termination_date IS NOT NULL;
END
$erp$;

CREATE TABLE IF NOT EXISTS payroll_pay_items (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    name text NOT NULL,
    kind text DEFAULT 'earning' NOT NULL,
    amount numeric(14,4) NOT NULL,
    is_taxable boolean DEFAULT true NOT NULL,
    books_to text DEFAULT 'expense' NOT NULL,
    effective_date date NOT NULL,
    reason text,
    status text DEFAULT 'draft' NOT NULL,
    approved_by text,
    approved_at timestamptz,
    paid_in_run_id text,
    payslip_id text,
    source_type text DEFAULT 'manual' NOT NULL,
    source_id text,
    source_line integer DEFAULT 1 NOT NULL,
    split_from_id text,
    correction_date date,
    correction_hours numeric(10,4),
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    deleted_at timestamptz,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT payroll_pay_items_name_check CHECK (btrim(name) <> ''),
    CONSTRAINT payroll_pay_items_kind_check CHECK (kind IN ('earning', 'deduction')),
    CONSTRAINT payroll_pay_items_amount_check CHECK (amount > 0),
    CONSTRAINT payroll_pay_items_books_to_check CHECK (
        books_to IN ('expense', 'withheld', 'employee_advance')
        AND (kind = 'deduction' OR books_to = 'expense')
    ),
    CONSTRAINT payroll_pay_items_status_check CHECK (status IN ('draft', 'approved', 'in_run', 'cancelled')),
    CONSTRAINT payroll_pay_items_paid_check CHECK (
        (status = 'in_run') = (paid_in_run_id IS NOT NULL)
        AND (payslip_id IS NULL OR paid_in_run_id IS NOT NULL)
    ),
    CONSTRAINT payroll_pay_items_source_check CHECK (btrim(source_type) <> '' AND source_line > 0),
    CONSTRAINT payroll_pay_items_correction_check CHECK ((correction_date IS NULL) = (correction_hours IS NULL)),
    CONSTRAINT payroll_pay_items_owner_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT payroll_pay_items_split_scope_fkey FOREIGN KEY (tenant_id, company_id, split_from_id)
        REFERENCES payroll_pay_items (tenant_id, company_id, id) ON DELETE SET NULL (split_from_id),
    CONSTRAINT payroll_pay_items_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id)
        REFERENCES employees (tenant_id, company_id, id),
    CONSTRAINT payroll_pay_items_run_scope_fkey FOREIGN KEY (tenant_id, company_id, paid_in_run_id)
        REFERENCES payroll_runs (tenant_id, company_id, id),
    CONSTRAINT payroll_pay_items_payslip_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id, paid_in_run_id, payslip_id)
        REFERENCES payslips (tenant_id, company_id, employee_id, payroll_run_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

-- One item per line of the record it came from; a split keeps the source.
CREATE UNIQUE INDEX IF NOT EXISTS payroll_pay_items_source_uidx
    ON payroll_pay_items (tenant_id, company_id, source_type, source_id, source_line)
    WHERE source_id IS NOT NULL AND split_from_id IS NULL AND status <> 'cancelled' AND deleted_at IS NULL;
-- What the next run pays.
CREATE INDEX IF NOT EXISTS payroll_pay_items_due_idx
    ON payroll_pay_items (tenant_id, company_id, status, effective_date);
CREATE INDEX IF NOT EXISTS payroll_pay_items_employee_idx
    ON payroll_pay_items (tenant_id, company_id, employee_id, paid_in_run_id, payslip_id);
CREATE INDEX IF NOT EXISTS payroll_pay_items_run_idx
    ON payroll_pay_items (tenant_id, company_id, paid_in_run_id) WHERE paid_in_run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payroll_pay_items_split_idx
    ON payroll_pay_items (tenant_id, company_id, split_from_id) WHERE split_from_id IS NOT NULL;

ALTER TABLE payroll_pay_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_pay_items FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'payroll_pay_items' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON payroll_pay_items
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
