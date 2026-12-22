-- Migration: 20261223030200_erp_vendor_item_packs.sql
--
-- A supplier's price may be for a pack: the unit it is quoted in, and how
-- many of the product's own unit one holds. min_quantity counts that unit. A
-- price without a unit is for one of the product's own unit, as before.
--
-- A supplier can quote the piece and the case from the same day, so the
-- unique index tells prices of different pack sizes apart.

DO $erp$
BEGIN
    ALTER TABLE vendor_items
        ADD COLUMN IF NOT EXISTS unit_of_measure text,
        ADD COLUMN IF NOT EXISTS units_per_pack numeric(18,8);
    ALTER TABLE vendor_items DROP CONSTRAINT IF EXISTS vendor_items_pack_check;
    ALTER TABLE vendor_items ADD CONSTRAINT vendor_items_pack_check CHECK (
        (units_per_pack IS NULL AND unit_of_measure IS NULL)
        OR (units_per_pack > 0 AND unit_of_measure IS NOT NULL)
    );
END
$erp$;

CREATE UNIQUE INDEX IF NOT EXISTS vendor_items_one_price_per_unit_start_idx
    ON vendor_items (tenant_id, company_id, vendor_id, product_id, COALESCE(product_variant_id, ''),
        currency, COALESCE(lower(unit_of_measure), ''), min_quantity, COALESCE(valid_from, '-infinity'::date));
DROP INDEX IF EXISTS vendor_items_one_price_per_start_idx;
