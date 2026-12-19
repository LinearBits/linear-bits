-- Separate resume content vs template/presentation, support patch-based
-- variants tied to base resume versions, add surgical cache indexes and
-- cover_letter cache namespace separation, and drop unused resume_parse_runs.

-- 1. linear_job.resumes: separate template/presentation & content hashes
-- while keeping mapping jsonb populated for rolling-deploy compatibility.
ALTER TABLE linear_job.resumes
    ADD COLUMN IF NOT EXISTS template_id text NOT NULL DEFAULT 'classic'::text,
    ADD COLUMN IF NOT EXISTS presentation jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS content_hash text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS section_hashes jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE linear_job.resumes
    DROP CONSTRAINT IF EXISTS resumes_presentation_object_check;

ALTER TABLE linear_job.resumes
    ADD CONSTRAINT resumes_presentation_object_check
    CHECK (jsonb_typeof(presentation) = 'object'::text);

ALTER TABLE linear_job.resumes
    DROP CONSTRAINT IF EXISTS resumes_section_hashes_object_check;

ALTER TABLE linear_job.resumes
    ADD CONSTRAINT resumes_section_hashes_object_check
    CHECK (jsonb_typeof(section_hashes) = 'object'::text);

ALTER TABLE linear_job.resumes
    DROP CONSTRAINT IF EXISTS resumes_content_hash_check;

ALTER TABLE linear_job.resumes
    ADD CONSTRAINT resumes_content_hash_check
    CHECK (content_hash = ''::text OR content_hash ~ '^[0-9a-f]{64}$'::text);

-- Backfill template_id and presentation from existing mapping JSON.
UPDATE linear_job.resumes
SET
    template_id = COALESCE(NULLIF(btrim(mapping->>'templateId'), ''), 'classic'),
    presentation = CASE
        WHEN jsonb_typeof(mapping->'presentation') = 'object' THEN mapping->'presentation'
        ELSE '{}'::jsonb
    END
WHERE mapping IS NOT NULL
  AND jsonb_typeof(mapping) = 'object'
  AND (
      (template_id = 'classic' AND NULLIF(btrim(mapping->>'templateId'), '') IS NOT NULL)
      OR (presentation = '{}'::jsonb AND jsonb_typeof(mapping->'presentation') = 'object')
  );

-- 2. linear_job.resume_variants: delta/patch tailoring + template inheritance
-- (empty template_id / NULL presentation inherits the base resume's look).
ALTER TABLE linear_job.resume_variants
    ADD COLUMN IF NOT EXISTS base_mapping_version integer,
    ADD COLUMN IF NOT EXISTS base_content_hash text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS patch jsonb,
    ADD COLUMN IF NOT EXISTS template_id text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS presentation jsonb,
    ADD COLUMN IF NOT EXISTS source_cache_key text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS model text NOT NULL DEFAULT ''::text,
    ADD COLUMN IF NOT EXISTS is_materialized_legacy boolean NOT NULL DEFAULT false;

ALTER TABLE linear_job.resume_variants
    DROP CONSTRAINT IF EXISTS resume_variants_patch_object_check;

ALTER TABLE linear_job.resume_variants
    ADD CONSTRAINT resume_variants_patch_object_check
    CHECK (patch IS NULL OR jsonb_typeof(patch) = 'object'::text);

ALTER TABLE linear_job.resume_variants
    DROP CONSTRAINT IF EXISTS resume_variants_presentation_object_check;

ALTER TABLE linear_job.resume_variants
    ADD CONSTRAINT resume_variants_presentation_object_check
    CHECK (presentation IS NULL OR jsonb_typeof(presentation) = 'object'::text);

ALTER TABLE linear_job.resume_variants
    DROP CONSTRAINT IF EXISTS resume_variants_base_content_hash_check;

ALTER TABLE linear_job.resume_variants
    ADD CONSTRAINT resume_variants_base_content_hash_check
    CHECK (base_content_hash = ''::text OR base_content_hash ~ '^[0-9a-f]{64}$'::text);

ALTER TABLE linear_job.resume_variants
    DROP CONSTRAINT IF EXISTS resume_variants_source_cache_key_check;

ALTER TABLE linear_job.resume_variants
    ADD CONSTRAINT resume_variants_source_cache_key_check
    CHECK (source_cache_key = ''::text OR source_cache_key ~ '^[0-9a-f]{64}$'::text);

-- Backfill pre-redesign rows as legacy full-mapping variants while capturing
-- any explicit template/presentation they already carried.
UPDATE linear_job.resume_variants
SET
    is_materialized_legacy = true,
    template_id = CASE
        WHEN jsonb_typeof(mapping) = 'object' THEN COALESCE(NULLIF(btrim(mapping->>'templateId'), ''), '')
        ELSE ''
    END,
    presentation = CASE
        WHEN jsonb_typeof(mapping->'presentation') = 'object' THEN mapping->'presentation'
        ELSE NULL
    END
WHERE patch IS NULL AND is_materialized_legacy = false;

CREATE INDEX IF NOT EXISTS resume_variants_resume_job_idx
    ON linear_job.resume_variants USING btree (resume_id, job_id)
    WHERE job_id IS NOT NULL;

-- 3. linear_job.resume_ai_cache: separate cover_letter namespace and add
-- composite index for recent-tailoring similarity reuse queries.
ALTER TABLE linear_job.resume_ai_cache
    DROP CONSTRAINT IF EXISTS resume_ai_cache_operation_check;

ALTER TABLE linear_job.resume_ai_cache
    ADD CONSTRAINT resume_ai_cache_operation_check
    CHECK (operation = ANY (ARRAY[
        'polish'::text,
        'edit'::text,
        'redesign'::text,
        'customize'::text,
        'cover_letter'::text
    ]));

CREATE INDEX IF NOT EXISTS resume_ai_cache_lookup_idx
    ON linear_job.resume_ai_cache USING btree (resume_id, owner_profile_id, operation, created_at DESC);

-- 4. Drop unused resume_parse_runs table (zero SQL queries or Go callers).
-- allow-destructive: linear_job.resume_parse_runs has zero SQL queries or Go callers across linear-bits and linear-job
DROP TABLE IF EXISTS linear_job.resume_parse_runs;
