-- Migration: 20261223010100_erp_sales_order_warehouse.sql
--
-- The warehouse a sales order ships from. It is where the order's goods are
-- set aside when it is confirmed, and what its deliveries and invoices ship
-- from unless they name another. Empty on every existing order: those keep
-- using the company's default warehouse.
--
-- The change runs inside a DO block because sqlc cannot resolve an
-- unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS warehouse_id text;
    ALTER TABLE sales_orders DROP CONSTRAINT IF EXISTS sales_orders_warehouse_scope_fkey;
    ALTER TABLE sales_orders ADD CONSTRAINT sales_orders_warehouse_scope_fkey
        FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES warehouses (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS sales_orders_warehouse_id_idx
        ON sales_orders (warehouse_id) WHERE warehouse_id IS NOT NULL;
END
$erp$;
