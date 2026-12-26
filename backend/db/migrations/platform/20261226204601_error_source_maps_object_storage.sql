-- Allow private JS error source maps to store multi-megabyte JSON payloads in
-- shared object storage (Railway Bucket / S3) while keeping release/asset
-- metadata and canonical content hashes in PostgreSQL.

ALTER TABLE platform.error_source_maps
    ADD COLUMN IF NOT EXISTS storage_key text;

ALTER TABLE platform.error_source_maps
    ADD COLUMN IF NOT EXISTS content_sha256 text;

ALTER TABLE platform.error_source_maps
    ALTER COLUMN source_map DROP NOT NULL;

ALTER TABLE platform.error_source_maps
    DROP CONSTRAINT IF EXISTS error_source_maps_source_map_check;

ALTER TABLE platform.error_source_maps
    ADD CONSTRAINT error_source_maps_source_map_check CHECK (
        (source_map IS NULL)
        OR (octet_length((source_map)::text) <= 10000000)
    );

ALTER TABLE platform.error_source_maps
    DROP CONSTRAINT IF EXISTS error_source_maps_payload_check;

ALTER TABLE platform.error_source_maps
    ADD CONSTRAINT error_source_maps_payload_check CHECK (
        (storage_key IS NOT NULL AND length(btrim(storage_key)) > 0)
        OR (source_map IS NOT NULL)
    );

ALTER TABLE platform.error_source_maps
    DROP CONSTRAINT IF EXISTS error_source_maps_storage_key_check;

ALTER TABLE platform.error_source_maps
    ADD CONSTRAINT error_source_maps_storage_key_check CHECK (
        (storage_key IS NULL)
        OR ((length(storage_key) >= 1) AND (length(storage_key) <= 512))
    );

ALTER TABLE platform.error_source_maps
    DROP CONSTRAINT IF EXISTS error_source_maps_content_sha256_check;

ALTER TABLE platform.error_source_maps
    ADD CONSTRAINT error_source_maps_content_sha256_check CHECK (
        (content_sha256 IS NULL)
        OR (content_sha256 ~ '^[0-9a-f]{64}$'::text)
    );
