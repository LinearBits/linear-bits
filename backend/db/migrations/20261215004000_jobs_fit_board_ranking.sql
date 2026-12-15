-- Migration: 20261215004000_jobs_fit_board_ranking.sql
-- Catalog fit, board ranking and eligibility (Linear Jobs Phase 3):
--   * jobtrace_match_scores.scorer_version labels which scorer wrote a row
--     (lexicon-v1 or hybrid-v1) so clients can label a score. Rows written
--     before it stay '' and are labelled from vector_score when read; no
--     backfill rewrites the table.
--   * jobtrace_fit_resume_activity records when a résumé was last used on the
--     board, one of the signals that picks the résumés scored on ingest.
--   * fx_rates and to_usd() replace the exchange rates hardcoded in the board
--     queries. A blank currency is read from the job's country, never assumed
--     to be USD; an unknown one converts to null.
--   * jobtrace_search_job_ids_syn() adds title synonyms to the board search.
--   * jobtrace_mutes.reason_code stores a structured dismiss reason that the
--     board turns into a soft ranking penalty.
-- Columns are added with constant defaults (no table rewrite) and their
-- checks NOT VALID, so the ACCESS EXCLUSIVE locks here are brief;
-- 20261215004200 validates the checks and 20261215004300 builds the
-- match-candidates index, each in its own file.

ALTER TABLE linear_job.jobtrace_match_scores
  ADD COLUMN IF NOT EXISTS scorer_version text NOT NULL DEFAULT '';

ALTER TABLE linear_job.jobtrace_match_scores
  DROP CONSTRAINT IF EXISTS jobtrace_match_scores_scorer_version_check;
ALTER TABLE linear_job.jobtrace_match_scores
  ADD CONSTRAINT jobtrace_match_scores_scorer_version_check CHECK (length(scorer_version) <= 40) NOT VALID;

CREATE TABLE IF NOT EXISTS linear_job.jobtrace_fit_resume_activity (
    resume_id uuid NOT NULL PRIMARY KEY REFERENCES linear_job.resumes(id) ON DELETE CASCADE,
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    last_used_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS jobtrace_fit_resume_activity_used_idx
  ON linear_job.jobtrace_fit_resume_activity (last_used_at DESC);

CREATE TABLE IF NOT EXISTS linear_job.fx_rates (
    currency text NOT NULL PRIMARY KEY,
    usd_per_unit numeric(24,12) NOT NULL,
    source text DEFAULT 'seed'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fx_rates_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
    CONSTRAINT fx_rates_rate_check CHECK (usd_per_unit > 0 AND usd_per_unit < 1000000),
    CONSTRAINT fx_rates_source_check CHECK (length(source) BETWEEN 1 AND 40)
);

COMMENT ON TABLE linear_job.fx_rates IS 'US dollars per unit of each currency, for salary filters and sorting. Seeded here, refreshed by platform admins (PUT /api/admin/jobs/fx-rates).';

INSERT INTO linear_job.fx_rates (currency, usd_per_unit) VALUES
  ('USD', 1.0), ('EUR', 1.08), ('GBP', 1.27), ('CAD', 0.73), ('AUD', 0.66), ('NZD', 0.6),
  ('CHF', 1.13), ('SEK', 0.095), ('NOK', 0.093), ('DKK', 0.145), ('PLN', 0.25), ('CZK', 0.043),
  ('HUF', 0.0027), ('RON', 0.22), ('INR', 0.012), ('JPY', 0.0067), ('CNY', 0.14), ('HKD', 0.128),
  ('SGD', 0.74), ('KRW', 0.00073), ('TWD', 0.031), ('BRL', 0.18), ('MXN', 0.055), ('ARS', 0.0011),
  ('COP', 0.00025), ('CLP', 0.0011), ('ILS', 0.27), ('AED', 0.27), ('SAR', 0.27), ('ZAR', 0.055),
  ('NGN', 0.00065), ('PHP', 0.018), ('IDR', 0.000063), ('MYR', 0.21), ('THB', 0.028),
  ('VND', 0.00004), ('TRY', 0.03), ('UAH', 0.024)
ON CONFLICT (currency) DO NOTHING;

-- The currency a job in country (a stored country name) is paid in when its
-- posting names none.
CREATE OR REPLACE FUNCTION linear_job.fx_country_currency(country text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case lower(trim(coalesce(country, '')))
    when 'united states' then 'USD' when 'united kingdom' then 'GBP' when 'canada' then 'CAD'
    when 'australia' then 'AUD' when 'new zealand' then 'NZD' when 'switzerland' then 'CHF'
    when 'sweden' then 'SEK' when 'norway' then 'NOK' when 'denmark' then 'DKK'
    when 'poland' then 'PLN' when 'czech republic' then 'CZK' when 'czechia' then 'CZK'
    when 'hungary' then 'HUF' when 'romania' then 'RON' when 'india' then 'INR'
    when 'japan' then 'JPY' when 'china' then 'CNY' when 'hong kong' then 'HKD'
    when 'singapore' then 'SGD' when 'south korea' then 'KRW' when 'taiwan' then 'TWD'
    when 'brazil' then 'BRL' when 'mexico' then 'MXN' when 'argentina' then 'ARS'
    when 'colombia' then 'COP' when 'chile' then 'CLP' when 'israel' then 'ILS'
    when 'united arab emirates' then 'AED' when 'saudi arabia' then 'SAR'
    when 'south africa' then 'ZAR' when 'nigeria' then 'NGN' when 'philippines' then 'PHP'
    when 'indonesia' then 'IDR' when 'malaysia' then 'MYR' when 'thailand' then 'THB'
    when 'vietnam' then 'VND' when 'turkey' then 'TRY' when 'ukraine' then 'UAH'
    when 'austria' then 'EUR' when 'belgium' then 'EUR' when 'croatia' then 'EUR'
    when 'cyprus' then 'EUR' when 'estonia' then 'EUR' when 'finland' then 'EUR'
    when 'france' then 'EUR' when 'germany' then 'EUR' when 'greece' then 'EUR'
    when 'ireland' then 'EUR' when 'italy' then 'EUR' when 'latvia' then 'EUR'
    when 'lithuania' then 'EUR' when 'luxembourg' then 'EUR' when 'malta' then 'EUR'
    when 'netherlands' then 'EUR' when 'portugal' then 'EUR' when 'slovakia' then 'EUR'
    when 'slovenia' then 'EUR' when 'spain' then 'EUR'
    else ''
  end
$$;

-- to_usd converts amount in currency (or, when currency is blank, in the
-- currency of country) to US dollars at the stored rate; null when the
-- currency is unknown or has no rate.
CREATE OR REPLACE FUNCTION linear_job.to_usd(amount numeric, currency text, country text) RETURNS numeric
    LANGUAGE sql STABLE PARALLEL SAFE
    AS $$
  select to_usd.amount * r.usd_per_unit
  from linear_job.fx_rates r
  where to_usd.amount is not null
    and r.currency = coalesce(nullif(upper(trim(coalesce(to_usd.currency, ''))), ''), linear_job.fx_country_currency(to_usd.country))
$$;

-- Board search with title synonyms: everything jobtrace_search_job_ids(q,
-- q_skill) finds, plus postings matching synonyms, a websearch query such as
-- '"software engineer" or "software developer"' ('' = none).
CREATE OR REPLACE FUNCTION linear_job.jobtrace_search_job_ids_syn(q text, q_skill text, synonyms text) RETURNS SETOF uuid
    LANGUAGE sql STABLE ROWS 2000 PARALLEL SAFE
    SET enable_seqscan TO 'off'
    AS $$
  select s.id from linear_job.jobtrace_search_job_ids(q, q_skill) as s(id)
  union all
  select j.id
  from linear_job.jobtrace_jobs j
  where coalesce(synonyms, '') <> ''
    and j.search_vector @@ websearch_to_tsquery('english', synonyms)
$$;

ALTER TABLE linear_job.jobtrace_mutes
  ADD COLUMN IF NOT EXISTS reason_code text NOT NULL DEFAULT '';

ALTER TABLE linear_job.jobtrace_mutes
  DROP CONSTRAINT IF EXISTS jobtrace_mutes_reason_code_check;
ALTER TABLE linear_job.jobtrace_mutes
  ADD CONSTRAINT jobtrace_mutes_reason_code_check CHECK (
    reason_code = ANY (ARRAY[''::text, 'seniority'::text, 'location'::text, 'pay'::text, 'role'::text, 'company'::text, 'not_interested'::text])
  ) NOT VALID;
