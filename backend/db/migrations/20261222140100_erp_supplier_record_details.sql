-- Migration: 20261222140100_erp_supplier_record_details.sql
--
-- What a purchase order, a supplier bill and a payment need to know about a
-- supplier: tax and registration numbers, the address, how the supplier charges
-- tax, and the bank details a payment goes to.
--
-- tax_treatment 'standard' keeps today's behaviour: bill lines are taxed as the
-- company's tax rules say. 'exempt' and 'not_registered' suppliers charge no
-- input tax.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE vendors
        ADD COLUMN IF NOT EXISTS tax_id              text,
        ADD COLUMN IF NOT EXISTS registration_number text,
        ADD COLUMN IF NOT EXISTS address             text,
        ADD COLUMN IF NOT EXISTS city                text,
        ADD COLUMN IF NOT EXISTS country             text,
        ADD COLUMN IF NOT EXISTS tax_treatment       text NOT NULL DEFAULT 'standard',
        ADD COLUMN IF NOT EXISTS bank_name           text,
        ADD COLUMN IF NOT EXISTS bank_account_number text,
        ADD COLUMN IF NOT EXISTS iban                text,
        ADD COLUMN IF NOT EXISTS swift               text;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'vendors'::regclass AND conname = 'vendors_tax_treatment_check'
    ) THEN
        ALTER TABLE vendors
            ADD CONSTRAINT vendors_tax_treatment_check
            CHECK (tax_treatment IN ('standard', 'exempt', 'not_registered')) NOT VALID;
        ALTER TABLE vendors VALIDATE CONSTRAINT vendors_tax_treatment_check;
    END IF;
END
$erp$;
