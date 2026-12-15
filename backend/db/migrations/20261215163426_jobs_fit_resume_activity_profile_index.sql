-- Migration: 20261215163426_jobs_fit_resume_activity_profile_index.sql
CREATE INDEX IF NOT EXISTS jobtrace_fit_resume_activity_profile_idx
  ON linear_job.jobtrace_fit_resume_activity (profile_id);
