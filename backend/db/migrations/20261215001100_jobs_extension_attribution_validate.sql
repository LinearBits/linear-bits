-- Migration: 20261215001100_jobs_extension_attribution_validate.sql
-- Validates the extension attribution foreign keys that
-- 20261215001000_jobs_extension_connections.sql added NOT VALID. VALIDATE
-- takes SHARE UPDATE EXCLUSIVE on the referencing table, so reads and writes
-- continue during the scan; running it in its own file keeps the earlier
-- file's ACCESS EXCLUSIVE locks from being held through it.

ALTER TABLE linear_job.jobtrace_applications
  VALIDATE CONSTRAINT jobtrace_applications_last_extension_token_id_fkey;

ALTER TABLE linear_job.jobtrace_application_events
  VALIDATE CONSTRAINT jobtrace_application_events_extension_token_id_fkey;
