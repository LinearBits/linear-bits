-- Allow feedback screenshots to store binary captures in shared object storage
-- (Railway Bucket / S3) while keeping report metadata in PostgreSQL and
-- retaining legacy bytea fallback for local/unmigrated rows.

ALTER TABLE platform.product_feedback_screenshots
    ADD COLUMN IF NOT EXISTS storage_key text;

ALTER TABLE platform.product_feedback_screenshots
    ALTER COLUMN data DROP NOT NULL;

ALTER TABLE platform.product_feedback_screenshots
    DROP CONSTRAINT IF EXISTS product_feedback_screenshots_payload_check;

ALTER TABLE platform.product_feedback_screenshots
    ADD CONSTRAINT product_feedback_screenshots_payload_check CHECK (
        (storage_key IS NOT NULL AND length(btrim(storage_key)) > 0)
        OR (data IS NOT NULL)
    );

ALTER TABLE platform.product_feedback_screenshots
    DROP CONSTRAINT IF EXISTS product_feedback_screenshots_storage_key_check;

ALTER TABLE platform.product_feedback_screenshots
    ADD CONSTRAINT product_feedback_screenshots_storage_key_check CHECK (
        (storage_key IS NULL)
        OR ((length(storage_key) >= 1) AND (length(storage_key) <= 512))
    );
