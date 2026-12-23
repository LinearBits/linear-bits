-- Migration: 20261223130300_erp_commission_payroll.sql
--
-- Commission paid with payroll. A payroll run gathers each employee's approved
-- commission into one pay item, and commission_entries.payroll_item_id says
-- which: an entry with one is paid by that payslip and by nothing else.
--
-- The commission was booked as a cost and as owed when it was approved, so the
-- pay item books to 'commission' and the run takes it off what is owed instead
-- of adding to payroll cost. payslips.commission_pay is that part of gross pay.
--
-- The changes run inside a DO block because sqlc cannot resolve an unqualified
-- suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE commission_entries ADD COLUMN IF NOT EXISTS payroll_item_id text;
    ALTER TABLE commission_entries DROP CONSTRAINT IF EXISTS commission_entries_payroll_item_scope_fkey;
    ALTER TABLE commission_entries ADD CONSTRAINT commission_entries_payroll_item_scope_fkey
        FOREIGN KEY (tenant_id, company_id, payroll_item_id) REFERENCES payroll_pay_items (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS commission_entries_payroll_item_idx
        ON commission_entries (tenant_id, company_id, payroll_item_id) WHERE payroll_item_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS commission_entries_to_pay_idx
        ON commission_entries (tenant_id, company_id, employee_id) WHERE status = 'approved' AND payroll_item_id IS NULL;

    ALTER TABLE payroll_pay_items DROP CONSTRAINT IF EXISTS payroll_pay_items_books_to_check;
    ALTER TABLE payroll_pay_items ADD CONSTRAINT payroll_pay_items_books_to_check CHECK (
        (kind = 'deduction' AND books_to IN ('expense', 'withheld', 'employee_advance'))
        OR (kind = 'earning' AND books_to IN ('expense', 'commission')));

    ALTER TABLE payslips ADD COLUMN IF NOT EXISTS commission_pay numeric(14,4) DEFAULT 0 NOT NULL;
    ALTER TABLE payslips DROP CONSTRAINT IF EXISTS payslips_commission_pay_check;
    ALTER TABLE payslips ADD CONSTRAINT payslips_commission_pay_check CHECK (commission_pay >= 0);
END
$erp$;
