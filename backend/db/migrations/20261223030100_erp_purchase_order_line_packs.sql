-- Migration: 20261223030100_erp_purchase_order_line_packs.sql
--
-- A purchase order line entered in packs: how many (pack_quantity) of the
-- unit named in unit_of_measure, how many of the product's own unit one held
-- when it was ordered (units_per_pack), and the price of one (pack_price).
-- quantity, received_quantity and unit_price stay in the product's own unit.
-- The size is kept on the line, so changing a product's pack later does not
-- change what was ordered. All three are NULL on a line ordered by the unit.

DO $erp$
BEGIN
    ALTER TABLE purchase_order_items
        ADD COLUMN IF NOT EXISTS units_per_pack numeric(18,8),
        ADD COLUMN IF NOT EXISTS pack_quantity numeric(14,4),
        ADD COLUMN IF NOT EXISTS pack_price numeric(14,4);
    ALTER TABLE purchase_order_items DROP CONSTRAINT IF EXISTS purchase_order_items_pack_check;
    ALTER TABLE purchase_order_items ADD CONSTRAINT purchase_order_items_pack_check CHECK (
        (pack_quantity IS NULL AND units_per_pack IS NULL AND pack_price IS NULL)
        OR (pack_quantity > 0 AND units_per_pack > 0 AND pack_price >= 0 AND unit_of_measure IS NOT NULL)
    );
END
$erp$;
