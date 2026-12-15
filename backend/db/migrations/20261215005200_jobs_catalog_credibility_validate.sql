-- Migration: 20261215005200_jobs_catalog_credibility_validate.sql
-- 1. Validates the checks 20261215005000 added NOT VALID. VALIDATE CONSTRAINT
--    scans under SHARE UPDATE EXCLUSIVE, so board reads and ingest writes
--    continue; every row passes (statuses were 'active' or 'gone', and the
--    new columns were added with defaults the check accepts).
-- 2. An earlier draft of 20261215005000 also cut cluster primaries whose
--    text a link-out source had copied, an employer's own posting among
--    them. Where that ran, the boards behind those rows forget their HTTP
--    validators, so the next poll fetches the listing in full and ingest
--    restores the text (and clears link_out). Nowhere else does any row
--    match, and the statement changes nothing.

ALTER TABLE linear_job.jobtrace_jobs
  VALIDATE CONSTRAINT jobtrace_jobs_status_check;

ALTER TABLE linear_job.jobtrace_jobs
  VALIDATE CONSTRAINT jobtrace_jobs_risk_flags_check;

UPDATE linear_job.jobtrace_companies c
SET http_etag = '', http_last_modified = ''
WHERE coalesce(c.ats_provider, '') <> ALL (ARRAY['builtin'::text, 'jsearch'::text, 'serpapi'::text])
  AND (c.http_etag <> '' OR c.http_last_modified <> '')
  AND EXISTS (
    SELECT 1 FROM linear_job.jobtrace_jobs j
    WHERE j.company_id = c.id AND j.link_out
  );
