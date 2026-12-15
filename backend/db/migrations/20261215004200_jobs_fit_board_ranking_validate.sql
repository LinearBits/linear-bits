-- Migration: 20261215004200_jobs_fit_board_ranking_validate.sql
-- Validates the checks 20261215004000 added NOT VALID. VALIDATE CONSTRAINT
-- scans under SHARE UPDATE EXCLUSIVE, so board reads and score writes
-- continue; every row passes, since the columns were added with defaults the
-- checks accept.

ALTER TABLE linear_job.jobtrace_match_scores
  VALIDATE CONSTRAINT jobtrace_match_scores_scorer_version_check;

ALTER TABLE linear_job.jobtrace_mutes
  VALIDATE CONSTRAINT jobtrace_mutes_reason_code_check;
