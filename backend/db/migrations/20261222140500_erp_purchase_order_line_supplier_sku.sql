-- Migration: 20261222140500_erp_purchase_order_line_supplier_sku.sql
--
-- The supplier's own code for an ordered item, kept on the line so the order
-- the supplier reads names it. Filled from the supplier's price list.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE purchase_order_items
        ADD COLUMN IF NOT EXISTS supplier_sku text;
END
$erp$;
