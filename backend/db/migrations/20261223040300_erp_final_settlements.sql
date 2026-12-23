-- What somebody who leaves is still owed besides their last salary: unused
-- leave, an end-of-service award, other pay, and what is taken back.
--
-- final_settlements is one leaver's settlement and final_settlement_lines what
-- it is made of. Approving it writes one approved pay item per line
-- (payroll_pay_items.source_type 'final_settlement'), which the final pay run
-- puts on the payslip, and takes the paid leave days off the balance.
-- service_start is the hire date it counts from: a person has one live
-- settlement per employment.
--
-- leave_types.leaving_payout says whether unused days of the type are paid out:
-- 'none' (every type until the company decides), 'earned' (the days earned by
-- the last day, less those taken) or 'balance' (every day left).
-- salary_components.counts_for_leaving adds a component to the pay that leave
-- and end of service are worked out from.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE leave_types ADD COLUMN IF NOT EXISTS leaving_payout text NOT NULL DEFAULT 'none';
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'leave_types_leaving_payout_check' AND conrelid = 'leave_types'::regclass
    ) THEN
        ALTER TABLE leave_types ADD CONSTRAINT leave_types_leaving_payout_check
            CHECK (leaving_payout IN ('none', 'earned', 'balance'));
    END IF;
    ALTER TABLE salary_components ADD COLUMN IF NOT EXISTS counts_for_leaving boolean NOT NULL DEFAULT false;
END
$erp$;

CREATE TABLE IF NOT EXISTS final_settlements (
    id text DEFAULT gen_random_uuid()::text PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    service_start date NOT NULL,
    last_day date NOT NULL,
    leaving_as text NOT NULL,
    status text DEFAULT 'draft' NOT NULL,
    service_years numeric(8, 4) NOT NULL,
    month_pay numeric(14, 4) NOT NULL,
    day_pay numeric(14, 4) NOT NULL,
    currency text NOT NULL,
    total_pay numeric(16, 4) DEFAULT 0 NOT NULL,
    total_deductions numeric(16, 4) DEFAULT 0 NOT NULL,
    notes text,
    prepared_by text NOT NULL,
    prepared_at timestamptz DEFAULT now() NOT NULL,
    approved_by text,
    approved_at timestamptz,
    cancelled_by text,
    cancelled_at timestamptz,
    cancel_reason text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT final_settlements_status_check CHECK (status IN ('draft', 'approved', 'cancelled')),
    CONSTRAINT final_settlements_leaving_as_check CHECK (leaving_as IN ('terminated', 'resigned')),
    CONSTRAINT final_settlements_dates_check CHECK (last_day >= service_start),
    CONSTRAINT final_settlements_amounts_check CHECK (
        month_pay >= 0 AND day_pay >= 0 AND total_pay >= 0 AND total_deductions >= 0 AND service_years >= 0
    ),
    CONSTRAINT final_settlements_approved_check CHECK (status <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
    CONSTRAINT final_settlements_cancelled_check CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL)),
    CONSTRAINT final_settlements_owner_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT final_settlements_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id)
        REFERENCES employees (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS final_settlements_employment_uidx
    ON final_settlements (tenant_id, company_id, employee_id, service_start) WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS final_settlements_employee_idx ON final_settlements (tenant_id, company_id, employee_id);
CREATE INDEX IF NOT EXISTS final_settlements_list_idx ON final_settlements (tenant_id, company_id, last_day);

CREATE TABLE IF NOT EXISTS final_settlement_lines (
    id text DEFAULT gen_random_uuid()::text PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    settlement_id text NOT NULL,
    sort_order integer NOT NULL,
    line_type text NOT NULL,
    name text NOT NULL,
    detail text,
    amount numeric(14, 4) NOT NULL,
    is_taxable boolean DEFAULT true NOT NULL,
    leave_type_id text,
    leave_year integer,
    days numeric(8, 2),
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT final_settlement_lines_type_check CHECK (
        line_type IN ('leave', 'end_of_service', 'other_pay', 'equipment', 'other_deduction')
    ),
    CONSTRAINT final_settlement_lines_name_check CHECK (btrim(name) <> ''),
    CONSTRAINT final_settlement_lines_amount_check CHECK (amount > 0),
    CONSTRAINT final_settlement_lines_leave_check CHECK (
        (line_type = 'leave') = (leave_type_id IS NOT NULL AND leave_year IS NOT NULL AND days IS NOT NULL AND days > 0)
    ),
    CONSTRAINT final_settlement_lines_order_key UNIQUE (tenant_id, company_id, settlement_id, sort_order),
    CONSTRAINT final_settlement_lines_settlement_scope_fkey FOREIGN KEY (tenant_id, company_id, settlement_id)
        REFERENCES final_settlements (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT final_settlement_lines_type_scope_fkey FOREIGN KEY (tenant_id, company_id, leave_type_id)
        REFERENCES leave_types (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS final_settlement_lines_leave_type_idx
    ON final_settlement_lines (tenant_id, company_id, leave_type_id) WHERE leave_type_id IS NOT NULL;

DO $erp$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['final_settlements', 'final_settlement_lines'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = t AND policyname = 'tenant_isolation') THEN
            EXECUTE format(
                'CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
        END IF;
    END LOOP;
END
$erp$;
