-- Receipts stored the session's midnight, while stock adjustments stored UTC midnight.
-- Recover receipt labels even when the migration runs in another time zone.
CREATE TEMP TABLE erp_batch_receipt_expiries ON COMMIT DROP AS
SELECT DISTINCT ON (b.id) b.id, candidate.day
FROM goods_receipts r
CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(r.items) = 'array' THEN r.items ELSE '[]'::jsonb END
) item
JOIN batches b ON b.tenant_id = r.tenant_id AND b.company_id = r.company_id
    AND b.product_id = item->>'product_id' AND b.batch_number = item->>'batch_number'
CROSS JOIN LATERAL (VALUES
    ((b.expiry_date AT TIME ZONE 'UTC')::date - 1),
    ((b.expiry_date AT TIME ZONE 'UTC')::date),
    ((b.expiry_date AT TIME ZONE 'UTC')::date + 1)
) candidate(day)
WHERE b.expiry_date IS NOT NULL AND r.status = 'received'
    AND item->>'expiry_date' = to_char(candidate.day, 'YYYY-MM-DD')
    AND abs(extract(epoch FROM (b.expiry_date AT TIME ZONE 'UTC') - candidate.day::timestamp)) <= 14 * 3600
ORDER BY b.id, r.created_at, r.id;

ALTER TABLE batches ALTER COLUMN expiry_date TYPE date USING
    CASE WHEN (expiry_date AT TIME ZONE 'UTC')::time = time '00:00'
         THEN (expiry_date AT TIME ZONE 'UTC')::date
         ELSE expiry_date::date END;

UPDATE batches b
SET expiry_date = r.day
FROM erp_batch_receipt_expiries r
WHERE b.id = r.id AND b.expiry_date IS DISTINCT FROM r.day;
