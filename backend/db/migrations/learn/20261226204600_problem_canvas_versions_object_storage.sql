-- Allow Study Canvas historical version snapshots to store binary Yjs payloads
-- in shared object storage (Railway Bucket / S3) while keeping metadata and
-- byte-budget accounting in PostgreSQL, retaining legacy bytea fallback.

ALTER TABLE learn.problem_canvas_versions
    ADD COLUMN IF NOT EXISTS storage_key text;

ALTER TABLE learn.problem_canvas_versions
    ADD COLUMN IF NOT EXISTS byte_size integer;

ALTER TABLE learn.problem_canvas_versions
    ALTER COLUMN doc DROP NOT NULL;

ALTER TABLE learn.problem_canvas_versions
    DROP CONSTRAINT IF EXISTS problem_canvas_versions_doc_check;

ALTER TABLE learn.problem_canvas_versions
    ADD CONSTRAINT problem_canvas_versions_doc_check CHECK (
        (doc IS NOT NULL AND octet_length(doc) >= 1 AND octet_length(doc) <= 524288)
        OR (
            doc IS NULL
            AND storage_key IS NOT NULL
            AND length(btrim(storage_key)) > 0
            AND byte_size IS NOT NULL
            AND byte_size >= 1
            AND byte_size <= 524288
        )
    );

ALTER TABLE learn.problem_canvas_versions
    DROP CONSTRAINT IF EXISTS problem_canvas_versions_storage_key_check;

ALTER TABLE learn.problem_canvas_versions
    ADD CONSTRAINT problem_canvas_versions_storage_key_check CHECK (
        (storage_key IS NULL)
        OR ((length(storage_key) >= 1) AND (length(storage_key) <= 512))
    );
