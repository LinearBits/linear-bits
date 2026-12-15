-- Migration: 20261215005100_jobs_work_restrictions.sql
-- Linear Jobs: work_restrictions holds the clearance and citizenship
-- requirements ingest reads from a posting's full text (jobs/policyrules
-- RequirementCodes): 'clearance' and 'citizenship:<us|uk|au|ca|any>', where
-- 'any' means the job's own country. A link-out posting keeps only an
-- excerpt, so for it this column, not the description, is what the posting
-- requires.
--
-- No backfill: ingest writes the column on each sighting. Until then a
-- link-out row whose sponsorship_details is 'clearance_or_citizenship' or
-- 'no_sponsorship_clearance' and whose work_restrictions is empty is read as
-- both a clearance and citizenship of the job's country.

ALTER TABLE linear_job.jobtrace_jobs
  ADD COLUMN IF NOT EXISTS work_restrictions text[] NOT NULL DEFAULT '{}'::text[];
