-- Board eligibility reads clearance and citizenship requirements from one
-- source: jobtrace_jobs.work_restrictions, the jobs/policyrules requirement
-- codes ingest writes ('clearance', 'citizenship:<us|uk|au|ca|any>', where
-- 'any' is the job's own country; added by 20261215005100). These functions
-- take the columns as arguments, so they hold no text patterns of their own
-- and do not depend on the later migrations that add the columns.
--
-- A link-out posting keeps only an excerpt, so its stored codes are all the
-- board can know. One whose sponsorship_details say clearance or citizenship
-- ('no_sponsorship_clearance', 'clearance_or_citizenship') but whose
-- work_restrictions ingest has not written yet is unread: it counts as both
-- a clearance and citizenship of its own country, as AI Apply treats it
-- (postingRequirements). Any other posting is read from its stored codes
-- alone.

CREATE OR REPLACE FUNCTION linear_job.jobtrace_restrictions_unread(details text, work_restrictions text[], link_out boolean) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select coalesce(link_out, false)
     and cardinality(coalesce(work_restrictions, '{}'::text[])) = 0
     and coalesce(details, '') in ('no_sponsorship_clearance', 'clearance_or_citizenship')
$$;

-- excludeClearance: the posting needs a security clearance.
CREATE OR REPLACE FUNCTION linear_job.jobtrace_requires_clearance(details text, work_restrictions text[], link_out boolean) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select 'clearance' = any(coalesce(work_restrictions, '{}'::text[]))
      or linear_job.jobtrace_restrictions_unread(details, work_restrictions, link_out)
$$;

-- Citizens-only roles the candidate is ruled out of. barred are the
-- requirement codes of countries the applicant vault says they are neither a
-- citizen nor a permanent resident of ('citizenship:us', ...); citizen_of are
-- the country names, as jobtrace_jobs.country stores them, that they are,
-- which decide 'citizenship:any' and unread link-out postings.
CREATE OR REPLACE FUNCTION linear_job.jobtrace_citizenship_barred(details text, work_restrictions text[], link_out boolean, country text, barred text[], citizen_of text[]) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select coalesce(work_restrictions, '{}'::text[]) && coalesce(barred, '{}'::text[])
      or (coalesce(country, '') <> ''
          and country <> all(coalesce(citizen_of, '{}'::text[]))
          and ('citizenship:any' = any(coalesce(work_restrictions, '{}'::text[]))
               or linear_job.jobtrace_restrictions_unread(details, work_restrictions, link_out)))
$$;
