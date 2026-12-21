-- Migration: 20261221030100_erp_list_sort_and_scan_indexes.sql
-- The lists of stock movements, sales orders, purchase orders, goods receipts,
-- quotations, returns, tax entries and sale lines open newest first, but only
-- the columns 20261220060549 covers were indexed in that order: each page of
-- these read and sorted the company's whole table. Stock movements had an index
-- on moved_at alone, which walks past every other company's newer rows to find
-- a page of this one's.
--
-- A scan at the till that is no product is looked for by customer card, customer
-- number, employee card and employee number. None had an index the equality can
-- use (the unique one on employee numbers is on lower(btrim(...))).
--
-- The entity API filters all of these by tenant and company, without
-- deleted_at, so no index is limited to deleted_at IS NULL.
--
-- The tables are locked together first, so a till that writes two of them
-- cannot deadlock with the builds. Reads continue while they run.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics;

DO $$
DECLARE
    previous text := current_setting('lock_timeout');
BEGIN
    PERFORM set_config('lock_timeout', '3s', true);
    FOR attempt IN 1..20 LOOP
        BEGIN
            LOCK TABLE customers, employees, goods_receipts, purchase_orders,
                quotations, returns, sale_items, sales_orders, stock_movements,
                tax_entries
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

CREATE INDEX IF NOT EXISTS idx_stock_movements_company_moved
    ON stock_movements (tenant_id, company_id, moved_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_sales_orders_company_order_date
    ON sales_orders (tenant_id, company_id, order_date DESC, id);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_company_issued
    ON purchase_orders (tenant_id, company_id, issued_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_goods_receipts_company_received
    ON goods_receipts (tenant_id, company_id, received_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_quotations_company_created
    ON quotations (tenant_id, company_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_returns_company_created
    ON returns (tenant_id, company_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_tax_entries_company_created
    ON tax_entries (tenant_id, company_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_sale_items_company_created
    ON sale_items (tenant_id, company_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_customers_company_barcode
    ON customers (tenant_id, company_id, barcode)
    WHERE barcode IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customers_company_number
    ON customers (tenant_id, company_id, customer_number)
    WHERE customer_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_employees_company_barcode
    ON employees (tenant_id, company_id, barcode)
    WHERE barcode IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_employees_company_number
    ON employees (tenant_id, company_id, employee_number)
    WHERE employee_number IS NOT NULL;
