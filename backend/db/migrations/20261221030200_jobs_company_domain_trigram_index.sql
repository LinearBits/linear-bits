-- Migration: 20261221030200_jobs_company_domain_trigram_index.sql
-- Global search matches companies on part of their name or domain. Only the
-- name had a trigram index, and an OR with one unindexed side reads the whole
-- table, so every search visited every company. With both sides indexed it
-- reads only the matches. Writes wait while it builds; reads do not.

CREATE INDEX IF NOT EXISTS jobtrace_companies_domain_trgm_idx
  ON linear_job.jobtrace_companies USING gin (lower(domain) public.gin_trgm_ops);
