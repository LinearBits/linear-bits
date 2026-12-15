-- Migration: 20261215002100_jobs_ai_apply_review_and_consent.sql
-- AI Apply user controls:
--   * review_before_submit (on unless the candidate turns it off; a missing
--     settings row reads as on) holds a run at Submit until the candidate
--     approves the answers AI Apply wrote. A held run keeps the answers it
--     waits on in review_answers; approving stores approved_answers and
--     requeues it with approved = true.
--   * consent_* records when, under which terms version and by whom AI Apply
--     was turned on.
--   * needs_you_digest_at / needs_you_alerted_at pace the "AI Apply needs you"
--     email and Telegram digest to one per 30 minutes per account.
--   * proof_screenshots lists the review and confirmation page captures the
--     runner uploaded (objects in the Jobs file store).
-- The checks are added NOT VALID, so this file holds its ACCESS EXCLUSIVE
-- locks only for catalog changes; 20261215002200 validates them under a lock
-- that lets reads and writes continue, and 20261215002300 builds the
-- needs_user index in its own transaction.

ALTER TABLE linear_job.jobtrace_ai_apply_settings
  ADD COLUMN IF NOT EXISTS review_before_submit boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS consent_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS consent_version text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS consent_actor text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS needs_you_digest_at timestamp with time zone;

ALTER TABLE linear_job.jobtrace_ai_apply_settings
  DROP CONSTRAINT IF EXISTS jobtrace_ai_apply_settings_consent_check;
ALTER TABLE linear_job.jobtrace_ai_apply_settings
  ADD CONSTRAINT jobtrace_ai_apply_settings_consent_check CHECK (
    consent_actor = ANY (ARRAY[''::text, 'self'::text, 'admin'::text])
    AND length(consent_version) <= 80
    AND ((consent_at IS NULL) = (consent_version = ''))
  ) NOT VALID;

ALTER TABLE linear_job.jobtrace_ai_apply_runs
  ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approved_answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS review_answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS proof_screenshots jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS needs_you_alerted_at timestamp with time zone;

ALTER TABLE linear_job.jobtrace_ai_apply_runs
  DROP CONSTRAINT IF EXISTS jobtrace_ai_apply_runs_review_arrays_check;
ALTER TABLE linear_job.jobtrace_ai_apply_runs
  ADD CONSTRAINT jobtrace_ai_apply_runs_review_arrays_check CHECK (
    jsonb_typeof(approved_answers) = 'array'
    AND jsonb_typeof(review_answers) = 'array'
    AND jsonb_typeof(proof_screenshots) = 'array'
  ) NOT VALID;
