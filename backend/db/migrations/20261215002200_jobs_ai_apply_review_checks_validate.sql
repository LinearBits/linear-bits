-- Migration: 20261215002200_jobs_ai_apply_review_checks_validate.sql
-- Validates the checks 20261215002100 added NOT VALID. VALIDATE CONSTRAINT
-- scans under SHARE UPDATE EXCLUSIVE, so reads and writes continue; every row
-- passes, since the columns were added with defaults the checks accept.

ALTER TABLE linear_job.jobtrace_ai_apply_settings
  VALIDATE CONSTRAINT jobtrace_ai_apply_settings_consent_check;

ALTER TABLE linear_job.jobtrace_ai_apply_runs
  VALIDATE CONSTRAINT jobtrace_ai_apply_runs_review_arrays_check;
