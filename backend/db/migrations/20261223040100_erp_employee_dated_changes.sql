-- Pay and job changes that take effect on their date, and leavers who keep
-- working until their last day.
--
-- employee_changes is one change of an employee's pay (salary, pay basis,
-- hourly rate) or job (title, department, manager, employment type, place of
-- work). changes holds the new values and previous the ones they replaced, by
-- column of employees; previous is known once the change is applied. The
-- employee row always holds what is in force today, so pay on an earlier day is
-- read by walking back from it. source "dated" is a change made for a date;
-- "edit" is a correction made on the employee's record: it is kept for the
-- history and moves no date.
--
-- employees.leaving_status is what employment_status becomes after the last
-- working day (termination_date) of somebody who is still working: "resigned"
-- or "terminated".

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS leaving_status text;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'employees_leaving_status_check' AND conrelid = 'employees'::regclass
    ) THEN
        ALTER TABLE employees ADD CONSTRAINT employees_leaving_status_check
            CHECK (leaving_status IS NULL OR leaving_status IN ('terminated', 'resigned'));
    END IF;
    -- Whose last working day may have passed: read every hour.
    CREATE INDEX IF NOT EXISTS employees_last_day_due_idx ON employees (termination_date)
        WHERE termination_date IS NOT NULL AND deleted_at IS NULL
          AND employment_status NOT IN ('terminated', 'resigned');
END
$erp$;

CREATE TABLE IF NOT EXISTS employee_changes (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    kind text NOT NULL,
    source text DEFAULT 'dated' NOT NULL,
    effective_from date NOT NULL,
    changes jsonb NOT NULL,
    previous jsonb,
    reason text,
    status text DEFAULT 'scheduled' NOT NULL,
    applied_at timestamptz,
    problem text,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT employee_changes_kind_check CHECK (kind IN ('pay', 'job')),
    CONSTRAINT employee_changes_source_check CHECK (source IN ('dated', 'edit')),
    CONSTRAINT employee_changes_status_check CHECK (status IN ('scheduled', 'applied', 'cancelled')),
    CONSTRAINT employee_changes_values_check CHECK (jsonb_typeof(changes) = 'object' AND changes <> '{}'::jsonb),
    CONSTRAINT employee_changes_applied_check CHECK (
        (status = 'applied') = (applied_at IS NOT NULL AND previous IS NOT NULL)
    ),
    CONSTRAINT employee_changes_edit_check CHECK (source <> 'edit' OR status = 'applied'),
    CONSTRAINT employee_changes_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id)
        REFERENCES employees (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS employee_changes_employee_idx
    ON employee_changes (tenant_id, company_id, employee_id, kind, effective_from);
-- One change of a kind for one day.
CREATE UNIQUE INDEX IF NOT EXISTS employee_changes_day_uidx
    ON employee_changes (tenant_id, company_id, employee_id, kind, effective_from)
    WHERE source = 'dated' AND status <> 'cancelled';
CREATE INDEX IF NOT EXISTS employee_changes_due_idx
    ON employee_changes (effective_from) WHERE status = 'scheduled';

ALTER TABLE employee_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_changes FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'employee_changes' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON employee_changes
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
