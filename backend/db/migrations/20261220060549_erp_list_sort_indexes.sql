-- Migration: 20261220060549_erp_list_sort_indexes.sql
-- Indexes for the sort orders the ERP's record lists ask for. The entity API
-- filters sales, payments, customers, journals and ledger lines by tenant and
-- company only, so an index limited to deleted_at IS NULL cannot serve them and
-- every page reads and sorts the company's whole table. The indexes here cover
-- every row; 20261220060551 drops the partial ones they replace.
--
-- The tables are locked together first, so a till that writes two of them
-- cannot deadlock with the builds. Reads continue while they run.

DO $$
DECLARE
    previous text := current_setting('lock_timeout');
BEGIN
    PERFORM set_config('lock_timeout', '3s', true);
    FOR attempt IN 1..20 LOOP
        BEGIN
            LOCK TABLE customers, invoices, journals, payments, products, sales,
                transaction_ledgers
                IN SHARE MODE;
            EXIT;
        EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
            IF attempt = 20 THEN
                RAISE;
            END IF;
            PERFORM pg_sleep(0.5);
        END;
    END LOOP;
    PERFORM set_config('lock_timeout', previous, true);
END $$;

CREATE INDEX IF NOT EXISTS idx_sales_company_created
    ON sales (tenant_id, company_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_customers_company_created
    ON customers (tenant_id, company_id, created_at DESC, id);

-- The list sorts paid_at DESC, which puts nulls first; the partial index had
-- them last.
CREATE INDEX IF NOT EXISTS idx_payments_company_paid
    ON payments (tenant_id, company_id, paid_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_transaction_ledgers_company_posted
    ON transaction_ledgers (tenant_id, company_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_journals_company_journal_date
    ON journals (tenant_id, company_id, journal_date);

CREATE INDEX IF NOT EXISTS idx_invoices_company_invoice_date
    ON invoices (tenant_id, company_id, invoice_date DESC, id);

CREATE INDEX IF NOT EXISTS idx_products_company_name
    ON products (tenant_id, company_id, name, id)
    WHERE deleted_at IS NULL;
