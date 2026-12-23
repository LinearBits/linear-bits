-- Migration: 20261223141547_jobs_drop_unused_jobtrace_jobs_vectors.sql
-- Created by `npm run new-migration -- jobs_drop_unused_jobtrace_jobs_vectors`
--
-- Remove unused embedding and full-text search_vector columns (plus dependent
-- trigger logic, functions, constraints, and indexes) from linear_job.jobtrace_jobs.
-- Readers and writers for job embeddings and browse FTS were removed in
-- linear-job commit 2f1e4df (Zero-Crawl merge, 2026-12-17); resume_chunks.embedding
-- and resumes.search_vector remain active and are untouched.
--
-- Before dropping, all 244,172 embedded rows (id, embedding_model,
-- embedding_dimensions, embedding) and the dropped DDL were archived to the
-- Railway production media bucket under:
--   db-backup/archived-tables/linear_job-jobtrace-embeddings-20261223/
--
-- Note: jobtrace_jobs_set_search_fields() also maintains linear_job.jobtrace_jobs.country,
-- so it is rewritten to keep country aligned and narrowed to location/remote updates.
-- Note: DROP COLUMN is metadata-only (instant, zero rewrite) and immediately
-- removes ~2.5 GiB uncompressed from pg_dump. Run VACUUM FULL linear_job.jobtrace_jobs
-- in a maintenance window afterwards to reclaim the ~1.7 GB TOAST space on disk.

CREATE OR REPLACE FUNCTION linear_job.jobtrace_jobs_set_search_fields() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin
  new.country := linear_job.job_country(new.location, new.remote);
  return new;
end;
$$;

DROP TRIGGER IF EXISTS jobtrace_jobs_set_search_fields ON linear_job.jobtrace_jobs;
CREATE TRIGGER jobtrace_jobs_set_search_fields
    BEFORE INSERT OR UPDATE OF location, remote ON linear_job.jobtrace_jobs
    FOR EACH ROW EXECUTE FUNCTION linear_job.jobtrace_jobs_set_search_fields();

DROP FUNCTION IF EXISTS linear_job.jobtrace_search_job_ids_syn(text, text, text);
DROP FUNCTION IF EXISTS linear_job.jobtrace_search_job_ids(text, text);
DROP FUNCTION IF EXISTS linear_job.jobtrace_jobs_search_vector(text, text, text, text, text, text[]);
DROP FUNCTION IF EXISTS linear_job.jobtrace_jobs_search_vector(text, text, text, text, text, text[], text[]);

DROP INDEX IF EXISTS linear_job.jobtrace_jobs_search_vector_idx;
DROP INDEX IF EXISTS linear_job.jobtrace_jobs_needs_embedding_idx;

ALTER TABLE linear_job.jobtrace_jobs
    DROP CONSTRAINT IF EXISTS jobtrace_jobs_embedding_dimensions_check,
    DROP CONSTRAINT IF EXISTS jobtrace_jobs_embedding_metadata_check;

-- allow-destructive: zero callers across linear-bits and linear-job since 2f1e4df; 244,172 embedded rows and dropped DDL archived to Railway media bucket under db-backup/archived-tables/linear_job-jobtrace-embeddings-20261223/
ALTER TABLE linear_job.jobtrace_jobs
    DROP COLUMN IF EXISTS search_vector,
    DROP COLUMN IF EXISTS embedding,
    DROP COLUMN IF EXISTS embedding_model,
    DROP COLUMN IF EXISTS embedding_dimensions;
