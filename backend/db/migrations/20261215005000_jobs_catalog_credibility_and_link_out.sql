-- Migration: 20261215005000_jobs_catalog_credibility_and_link_out.sql
-- Linear Jobs catalog lifecycle, credibility and source compliance:
-- 1. A posting whose source died or can no longer be checked leaves 'active':
--    'gone' when its board was removed, 'unverified' when nothing can confirm
--    it. A later sighting makes it active again.
-- 2. risk_flags holds the posting-health and scam flags ingest reads from
--    the posting (jobs/policyrules), plus user_reported.
-- 3. link_out marks a posting whose source (BuiltIn's undocumented API,
--    JSearch, SerpAPI) may only be shown as a short excerpt; link_out_url is
--    the original posting the reader is sent to.
-- 4. jobtrace_job_reports stores members' "Report posting" submissions, one
--    per member and posting; they raise the posting's ghost score.
-- 5. Text already stored from those sources is cut to the same excerpt by
--    the ingest worker's batched content backfill (jobs/ingest
--    BackfillPostingContent), not here, so no statement holds jobtrace_jobs
--    while it rewrites rows. Only rows whose own source is one of those
--    providers are cut.
--
-- The checks are added NOT VALID; 20261215005200 validates them.

-- 1. Lifecycle states.
ALTER TABLE linear_job.jobtrace_jobs
  DROP CONSTRAINT IF EXISTS jobtrace_jobs_status_check;
ALTER TABLE linear_job.jobtrace_jobs
  ADD CONSTRAINT jobtrace_jobs_status_check CHECK (
    status = ANY (ARRAY['active'::text, 'gone'::text, 'unverified'::text])
  ) NOT VALID;

-- 2 and 3. Risk flags and link-out.
ALTER TABLE linear_job.jobtrace_jobs
  ADD COLUMN IF NOT EXISTS risk_flags text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS link_out boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS link_out_url text NOT NULL DEFAULT '';

ALTER TABLE linear_job.jobtrace_jobs
  DROP CONSTRAINT IF EXISTS jobtrace_jobs_risk_flags_check;
ALTER TABLE linear_job.jobtrace_jobs
  ADD CONSTRAINT jobtrace_jobs_risk_flags_check CHECK (
    cardinality(risk_flags) <= 16 AND length(link_out_url) <= 2048
  ) NOT VALID;

COMMENT ON COLUMN linear_job.jobtrace_jobs.risk_flags IS 'Posting-health and scam flags from jobs/policyrules (reposted, evergreen_pool, third_party_recruiter, pay_undisclosed, vague_scope, scam_payment, scam_check, scam_identity, scam_chat) plus user_reported. They add their weights to ghost_score.';
COMMENT ON COLUMN linear_job.jobtrace_jobs.link_out IS 'The description is an excerpt of a source that may not be republished; show it with a link to link_out_url.';

-- 4. Member reports.
CREATE TABLE IF NOT EXISTS linear_job.jobtrace_job_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    job_id uuid NOT NULL,
    profile_id uuid NOT NULL,
    reason text NOT NULL,
    details text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT jobtrace_job_reports_pkey PRIMARY KEY (id),
    CONSTRAINT jobtrace_job_reports_job_profile_key UNIQUE (job_id, profile_id),
    CONSTRAINT jobtrace_job_reports_reason_check CHECK (
      reason = ANY (ARRAY['closed'::text, 'ghost'::text, 'scam'::text, 'misleading'::text, 'duplicate'::text, 'other'::text])
    ),
    CONSTRAINT jobtrace_job_reports_details_check CHECK (length(details) <= 1000),
    CONSTRAINT jobtrace_job_reports_job_id_fkey FOREIGN KEY (job_id)
      REFERENCES linear_job.jobtrace_jobs(id) ON DELETE CASCADE,
    CONSTRAINT jobtrace_job_reports_profile_id_fkey FOREIGN KEY (profile_id)
      REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS jobtrace_job_reports_profile_idx
  ON linear_job.jobtrace_job_reports (profile_id, created_at DESC);

COMMENT ON TABLE linear_job.jobtrace_job_reports IS 'A member''s report that a catalog posting is closed, a ghost, a scam, misleading or a duplicate. One per member and posting; merges move reports to the surviving posting.';
