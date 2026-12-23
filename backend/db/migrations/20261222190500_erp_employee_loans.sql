-- Migration: 20261222190500_erp_employee_loans.sql
--
-- Salary advances and staff loans.
--
-- employee_loans is what the company agreed to lend an employee and what is
-- still owed (outstanding, in the company currency). Someone other than the
-- employee and the person who wrote it approves it; paying it out debits the
-- new employee_advances_receivable posting account and plans one approved pay
-- item per instalment (payroll_pay_items, source_type employee_loan), which
-- the payroll runs take like any other deduction.
--
-- employee_loan_entries is every movement of what is owed, signed: paid_out
-- raises it; payroll (an approved run took an instalment), repayment and
-- write_off lower it; the reversal of each is a row of its own that names the
-- one it undoes. A run's rows name its pay item, so a run takes an instalment
-- once.
--
-- Every company with a posting profile (it maps payroll_payable) gets the
-- standard account 1150 where it has none of that code, mapped to the new
-- posting account. A company that already had a 1150 made it for something else
-- (the standard chart had none), so it picks its account in Settings, Finance,
-- Default accounts before a loan is paid out.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS employee_loans (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    employee_id text NOT NULL,
    kind text DEFAULT 'advance' NOT NULL,
    principal numeric(14,4) NOT NULL,
    installment_amount numeric(14,4) NOT NULL,
    first_deduction_date date NOT NULL,
    outstanding numeric(14,4) DEFAULT 0 NOT NULL,
    status text DEFAULT 'requested' NOT NULL,
    reason text,
    decision_note text,
    approved_by text,
    approved_at timestamptz,
    paid_out_on date,
    payment_account_id text,
    payment_method text,
    payment_reference text,
    journal_id text,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    deleted_at timestamptz,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT employee_loans_kind_check CHECK (kind IN ('advance', 'loan')),
    CONSTRAINT employee_loans_amounts_check CHECK (
        principal > 0 AND installment_amount > 0 AND installment_amount <= principal
        AND outstanding >= 0 AND outstanding <= principal
    ),
    CONSTRAINT employee_loans_status_check CHECK (
        status IN ('requested', 'approved', 'active', 'settled', 'written_off', 'rejected', 'cancelled')
        AND (status = 'active') = (outstanding > 0)
    ),
    CONSTRAINT employee_loans_method_check CHECK (payment_method IS NULL OR payment_method IN ('bank', 'cash', 'other')),
    CONSTRAINT employee_loans_paid_out_check CHECK (
        status NOT IN ('active', 'settled', 'written_off') OR (paid_out_on IS NOT NULL AND payment_account_id IS NOT NULL)
    ),
    CONSTRAINT employee_loans_owner_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT employee_loans_employee_scope_fkey FOREIGN KEY (tenant_id, company_id, employee_id)
        REFERENCES employees (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS employee_loans_employee_idx
    ON employee_loans (tenant_id, company_id, employee_id, status);
CREATE INDEX IF NOT EXISTS employee_loans_status_idx
    ON employee_loans (tenant_id, company_id, status, created_at DESC);

ALTER TABLE employee_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_loans FORCE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS employee_loan_entries (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    loan_id text NOT NULL,
    entry_type text NOT NULL,
    amount numeric(14,4) NOT NULL,
    entry_date date NOT NULL,
    payment_account_id text,
    payment_method text,
    reference text,
    reason text,
    journal_id text,
    payroll_run_id text,
    pay_item_id text,
    reverses_entry_id text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT employee_loan_entries_type_check CHECK (
        entry_type IN ('paid_out', 'payroll', 'repayment', 'write_off', 'reversal')
    ),
    CONSTRAINT employee_loan_entries_amount_check CHECK (
        amount <> 0
        AND (entry_type <> 'paid_out' OR amount > 0)
        AND (entry_type NOT IN ('payroll', 'repayment', 'write_off') OR amount < 0)
    ),
    CONSTRAINT employee_loan_entries_reversal_check CHECK ((entry_type = 'reversal') = (reverses_entry_id IS NOT NULL)),
    CONSTRAINT employee_loan_entries_payroll_check CHECK (
        entry_type <> 'payroll' OR (payroll_run_id IS NOT NULL AND pay_item_id IS NOT NULL)
    ),
    CONSTRAINT employee_loan_entries_owner_scope_key UNIQUE (tenant_id, company_id, loan_id, id),
    CONSTRAINT employee_loan_entries_loan_scope_fkey FOREIGN KEY (tenant_id, company_id, loan_id)
        REFERENCES employee_loans (tenant_id, company_id, id),
    CONSTRAINT employee_loan_entries_reverses_fkey FOREIGN KEY (tenant_id, company_id, loan_id, reverses_entry_id)
        REFERENCES employee_loan_entries (tenant_id, company_id, loan_id, id),
    CONSTRAINT employee_loan_entries_run_scope_fkey FOREIGN KEY (tenant_id, company_id, payroll_run_id)
        REFERENCES payroll_runs (tenant_id, company_id, id),
    CONSTRAINT employee_loan_entries_item_scope_fkey FOREIGN KEY (tenant_id, company_id, pay_item_id)
        REFERENCES payroll_pay_items (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS employee_loan_entries_loan_idx
    ON employee_loan_entries (tenant_id, company_id, loan_id, created_at);
-- An entry is undone once, and a run takes an instalment once.
CREATE UNIQUE INDEX IF NOT EXISTS employee_loan_entries_reverses_uidx
    ON employee_loan_entries (tenant_id, company_id, loan_id, reverses_entry_id) WHERE reverses_entry_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS employee_loan_entries_payroll_uidx
    ON employee_loan_entries (tenant_id, company_id, payroll_run_id, pay_item_id) WHERE entry_type = 'payroll';
CREATE INDEX IF NOT EXISTS employee_loan_entries_item_idx
    ON employee_loan_entries (tenant_id, company_id, pay_item_id) WHERE pay_item_id IS NOT NULL;

ALTER TABLE employee_loan_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_loan_entries FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'employee_loans' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON employee_loans
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'employee_loan_entries' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON employee_loan_entries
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
    SELECT gen_random_uuid()::text, p.tenant_id, p.company_id, '1150',
           CASE WHEN l.account_name LIKE '% - %'
                THEN 'سلف وقروض العاملين - Employee Advances & Loans'
                ELSE 'Employee Advances & Loans' END,
           'asset', 'employee_advances', true, true, 'Standard asset account'
    FROM posting_accounts p
    JOIN chart_of_accounts l
      ON l.tenant_id = p.tenant_id AND l.company_id = p.company_id AND l.id = p.account_id
    WHERE p.symbol = 'payroll_payable'
      AND NOT EXISTS (
          SELECT 1 FROM chart_of_accounts c
          WHERE c.tenant_id = p.tenant_id AND c.company_id = p.company_id
            AND c.account_code = '1150' AND c.deleted_at IS NULL);

    INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
    SELECT c.tenant_id, c.company_id, 'employee_advances_receivable', c.id
    FROM chart_of_accounts c
    JOIN posting_accounts p
      ON p.tenant_id = c.tenant_id AND p.company_id = c.company_id AND p.symbol = 'payroll_payable'
    WHERE c.account_code = '1150' AND c.deleted_at IS NULL AND c.account_type = 'asset'
      AND c.account_subtype = 'employee_advances'
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
END
$erp$;
