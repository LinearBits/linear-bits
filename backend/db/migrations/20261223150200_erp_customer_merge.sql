-- Migration: 20261223150200_erp_customer_merge.sql
--
-- The same customer was often on two cards, with their invoices, points and
-- credit split between them, and there was no way to make them one.
--
-- customers.merged_into_id: the customer this card was joined to. The card
-- stays, archived, so that old papers that name it still lead to the customer.
-- merged_at is when. The key keeps both cards in one company.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    ALTER TABLE customers ADD COLUMN IF NOT EXISTS merged_into_id text;
    ALTER TABLE customers ADD COLUMN IF NOT EXISTS merged_at timestamptz;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'customers'::regclass AND conname = 'customers_merged_into_fkey') THEN
        ALTER TABLE customers ADD CONSTRAINT customers_merged_into_fkey
            FOREIGN KEY (tenant_id, company_id, merged_into_id) REFERENCES customers (tenant_id, company_id, id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'customers'::regclass AND conname = 'customers_merged_into_check') THEN
        ALTER TABLE customers ADD CONSTRAINT customers_merged_into_check
            CHECK (merged_into_id IS NULL OR (merged_into_id <> id AND merged_at IS NOT NULL));
    END IF;

    CREATE INDEX IF NOT EXISTS customers_merged_into_idx ON customers (tenant_id, company_id, merged_into_id) WHERE merged_into_id IS NOT NULL;
END
$$;
