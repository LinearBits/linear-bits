-- Migration: 20261223030500_erp_purchase_order_warehouse.sql
--
-- The warehouse an order is for, so what a branch already has on order counts
-- against what it still needs, and its goods are received there. An order
-- without one is received wherever the receipt says, as before.

DO $erp$
BEGIN
    ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS warehouse_id text;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'purchase_orders_warehouse_scope_fkey') THEN
        ALTER TABLE purchase_orders ADD CONSTRAINT purchase_orders_warehouse_scope_fkey
            FOREIGN KEY (tenant_id, company_id, warehouse_id) REFERENCES warehouses (tenant_id, company_id, id) NOT VALID;
        ALTER TABLE purchase_orders VALIDATE CONSTRAINT purchase_orders_warehouse_scope_fkey;
    END IF;
END
$erp$;

CREATE INDEX IF NOT EXISTS idx_purchase_orders_warehouse
    ON purchase_orders (tenant_id, company_id, warehouse_id) WHERE warehouse_id IS NOT NULL;
