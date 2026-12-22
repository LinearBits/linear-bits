-- Migration: 20261223030300_erp_stock_count_line_packs.sql
--
-- How a stock count line was counted when some of it was counted in packs:
-- pack_quantity of the unit named, each holding units_per_pack of the
-- product's own unit. counted_quantity stays the whole count in the product's
-- own unit, loose pieces included. NULL when nothing was counted in packs.

DO $erp$
BEGIN
    ALTER TABLE stock_count_items
        ADD COLUMN IF NOT EXISTS unit_of_measure text,
        ADD COLUMN IF NOT EXISTS units_per_pack numeric(18,8),
        ADD COLUMN IF NOT EXISTS pack_quantity numeric(14,4);
    ALTER TABLE stock_count_items DROP CONSTRAINT IF EXISTS stock_count_items_pack_check;
    ALTER TABLE stock_count_items ADD CONSTRAINT stock_count_items_pack_check CHECK (
        (pack_quantity IS NULL AND units_per_pack IS NULL AND unit_of_measure IS NULL)
        OR (pack_quantity > 0 AND units_per_pack > 0 AND unit_of_measure IS NOT NULL)
    );
END
$erp$;
