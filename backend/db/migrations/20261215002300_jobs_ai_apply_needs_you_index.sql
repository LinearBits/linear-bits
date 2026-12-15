-- Migration: 20261215002300_jobs_ai_apply_needs_you_index.sql
-- Index for the "AI Apply needs you" digest. The migration runner applies
-- every file in a transaction, which CREATE INDEX CONCURRENTLY cannot run in,
-- so the build takes a SHARE lock (reads continue, writes wait). Its own file
-- keeps that lock to this one build and the backfill the index serves.

CREATE INDEX IF NOT EXISTS jobtrace_ai_apply_runs_needs_user_idx
  ON linear_job.jobtrace_ai_apply_runs (profile_id)
  WHERE status = 'needs_user';

-- Runs already waiting on the candidate were announced in-app when they
-- stopped; the first digest covers only what stops from now on.
UPDATE linear_job.jobtrace_ai_apply_runs
   SET needs_you_alerted_at = now()
 WHERE status = 'needs_user' AND needs_you_alerted_at IS NULL;
