-- Migration: 20261215004300_jobs_match_candidates_index.sql
-- Serves the newest-first scan of canonical active jobs that score-on-ingest
-- and the board rescore read (ListActiveJobtraceJobsForMatch). The migration
-- runner applies every file in a transaction, which CREATE INDEX
-- CONCURRENTLY cannot run in, so the build takes a SHARE lock (reads
-- continue, writes wait); its own file keeps that lock to this one build.

CREATE INDEX IF NOT EXISTS jobtrace_jobs_match_candidates_idx
  ON linear_job.jobtrace_jobs (first_seen_at DESC, id DESC)
  WHERE status = 'active' AND is_canonical AND NOT hidden;
