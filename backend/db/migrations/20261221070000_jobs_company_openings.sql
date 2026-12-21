-- Migration: 20261221070000_jobs_company_openings.sql
-- How many roles each employer in the Linear Jobs company directory has open,
-- and their titles. Nothing crawls: a row is refreshed when a signed-in member
-- looks at that employer, or when Job Companion shares the titles of a careers
-- page a member is reading. No job description is stored, and nothing here says
-- which member caused a read.
--   * company_opening_stats: one row per directory slug.
--   * company_openings: titles that link to the employer's own posting.

CREATE TABLE IF NOT EXISTS linear_job.company_opening_stats (
  company_slug text NOT NULL,
  source text NOT NULL DEFAULT 'board',
  open_roles integer,
  new_roles_7d integer,
  remote_roles integer,
  role_mix jsonb NOT NULL DEFAULT '[]'::jsonb,
  checked_at timestamp with time zone,
  attempted_at timestamp with time zone,
  failures integer NOT NULL DEFAULT 0,
  CONSTRAINT company_opening_stats_pkey PRIMARY KEY (company_slug),
  CONSTRAINT company_opening_stats_slug_check CHECK (company_slug <> '' AND char_length(company_slug) <= 160),
  CONSTRAINT company_opening_stats_source_check CHECK (source IN ('board', 'companion')),
  CONSTRAINT company_opening_stats_counts_check CHECK (
    (open_roles IS NULL OR open_roles >= 0)
    AND (new_roles_7d IS NULL OR new_roles_7d >= 0)
    AND (remote_roles IS NULL OR remote_roles >= 0)
    AND failures >= 0
  ),
  CONSTRAINT company_opening_stats_role_mix_check CHECK (
    jsonb_typeof(role_mix) = 'array' AND octet_length(role_mix::text) <= 4096
  )
);

CREATE TABLE IF NOT EXISTS linear_job.company_openings (
  company_slug text NOT NULL,
  url text NOT NULL,
  title text NOT NULL,
  location text NOT NULL DEFAULT '',
  remote boolean NOT NULL DEFAULT false,
  posted_at timestamp with time zone,
  first_seen_at timestamp with time zone NOT NULL DEFAULT now(),
  last_seen_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT company_openings_pkey PRIMARY KEY (company_slug, url),
  CONSTRAINT company_openings_company_slug_fkey FOREIGN KEY (company_slug)
    REFERENCES linear_job.company_opening_stats(company_slug) ON DELETE CASCADE,
  CONSTRAINT company_openings_text_check CHECK (
    title <> '' AND char_length(title) <= 200
    AND char_length(location) <= 160
    AND url ~ '^https://' AND char_length(url) <= 1000
  )
);

CREATE INDEX IF NOT EXISTS company_openings_title_trgm_idx
  ON linear_job.company_openings USING gin (lower(title) public.gin_trgm_ops);
