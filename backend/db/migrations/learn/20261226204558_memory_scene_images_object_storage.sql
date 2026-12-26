-- Allow Scene Book image uploads to store binary payloads in shared object
-- storage (Railway Bucket / S3) while keeping metadata in PostgreSQL and
-- retaining legacy bytea fallback for local/unmigrated rows.

ALTER TABLE learn.memory_scene_images
    ADD COLUMN IF NOT EXISTS storage_key text;

ALTER TABLE learn.memory_scene_images
    ALTER COLUMN data DROP NOT NULL;

ALTER TABLE learn.memory_scene_images
    DROP CONSTRAINT IF EXISTS memory_scene_images_size_check;

ALTER TABLE learn.memory_scene_images
    ADD CONSTRAINT memory_scene_images_size_check CHECK (
        (byte_size >= 1)
        AND (byte_size <= 6291456)
        AND (
            (data IS NULL AND storage_key IS NOT NULL AND length(btrim(storage_key)) > 0)
            OR (data IS NOT NULL AND octet_length(data) = byte_size)
        )
    );

ALTER TABLE learn.memory_scene_images
    DROP CONSTRAINT IF EXISTS memory_scene_images_storage_key_check;

ALTER TABLE learn.memory_scene_images
    ADD CONSTRAINT memory_scene_images_storage_key_check CHECK (
        (storage_key IS NULL)
        OR ((length(storage_key) >= 1) AND (length(storage_key) <= 512))
    );
