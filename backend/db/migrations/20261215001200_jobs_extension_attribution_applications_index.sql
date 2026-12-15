-- Migration: 20261215001200_jobs_extension_attribution_applications_index.sql
-- Index for the ON DELETE SET NULL of
-- jobtrace_applications_last_extension_token_id_fkey. The migration runner
-- applies every file in a transaction, which CREATE INDEX CONCURRENTLY cannot
-- run in, so the build takes a SHARE lock (reads continue, writes wait). Its
-- own file keeps that lock to this one build.

CREATE INDEX IF NOT EXISTS jobtrace_applications_last_extension_token_id_idx
  ON linear_job.jobtrace_applications (last_extension_token_id)
  WHERE last_extension_token_id IS NOT NULL;
