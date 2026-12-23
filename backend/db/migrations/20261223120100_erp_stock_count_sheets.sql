-- Migration: 20261223120100_erp_stock_count_sheets.sql
--
-- A stock count kept on the server while it is counted, so several people can
-- count one warehouse and go on another day or on another device.
--
-- stock_counts.completed_at is when the counting ended and the differences
-- were worked out. stock_counts.part says which part of the warehouse is
-- counted (a category, a shelf), empty for all of it.
--
-- stock_count_items.added says whether a counter added the line because the
-- books did not expect the item; it is NULL on a count recorded in one go,
-- which has no sheet. A line of a sheet is counted once counted_at is set.
-- serial_numbers and batches are the units found of a tracked item, and
-- differences what approving the count moves of them.

DO $erp$
BEGIN
    ALTER TABLE stock_counts
        ADD COLUMN IF NOT EXISTS completed_at timestamptz,
        ADD COLUMN IF NOT EXISTS part jsonb;

    ALTER TABLE stock_count_items
        ADD COLUMN IF NOT EXISTS added boolean,
        ADD COLUMN IF NOT EXISTS counted_at timestamptz,
        ADD COLUMN IF NOT EXISTS counted_by text,
        ADD COLUMN IF NOT EXISTS serial_numbers jsonb,
        ADD COLUMN IF NOT EXISTS batches jsonb,
        ADD COLUMN IF NOT EXISTS differences jsonb;
    ALTER TABLE stock_count_items DROP CONSTRAINT IF EXISTS stock_count_items_units_check;
    ALTER TABLE stock_count_items ADD CONSTRAINT stock_count_items_units_check CHECK (
        (serial_numbers IS NULL OR jsonb_typeof(serial_numbers) = 'array')
        AND (batches IS NULL OR jsonb_typeof(batches) = 'array')
        AND (differences IS NULL OR jsonb_typeof(differences) = 'object')
    );

    -- One line per item on a sheet. Counts recorded in one go may hold an item
    -- twice from before that was refused, so they are left out.
    CREATE UNIQUE INDEX IF NOT EXISTS stock_count_items_sheet_line_key
        ON stock_count_items (stock_count_id, product_id, COALESCE(product_variant_id, ''))
        WHERE added IS NOT NULL AND deleted_at IS NULL;
END
$erp$;
