-- Migration: 20261215001300_jobs_extension_attribution_events_index.sql
-- Index for the ON DELETE SET NULL of
-- jobtrace_application_events_extension_token_id_fkey. Built in its own
-- transaction for the reason given in
-- 20261215001200_jobs_extension_attribution_applications_index.sql.

CREATE INDEX IF NOT EXISTS jobtrace_application_events_extension_token_id_idx
  ON linear_job.jobtrace_application_events (extension_token_id)
  WHERE extension_token_id IS NOT NULL;
