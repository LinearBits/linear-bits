-- Migration: 20261222140200_erp_expense_supplier_and_tax.sql
--
-- Who an expense was bought from (a supplier on file or a name) and the tax its
-- receipt shows. tax_amount is part of the amount; 0 keeps today's behaviour,
-- where the whole amount is the cost.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE expenses
        ADD COLUMN IF NOT EXISTS supplier_id   text,
        ADD COLUMN IF NOT EXISTS supplier_name text,
        ADD COLUMN IF NOT EXISTS tax_amount    numeric(14,4) NOT NULL DEFAULT 0;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'expenses'::regclass AND conname = 'expenses_tax_amount_check'
    ) THEN
        ALTER TABLE expenses
            ADD CONSTRAINT expenses_tax_amount_check CHECK (tax_amount >= 0) NOT VALID;
        ALTER TABLE expenses VALIDATE CONSTRAINT expenses_tax_amount_check;
    END IF;
END
$erp$;
