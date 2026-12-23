-- Migration: 20261223133031_jobs_drop_archived_blob_tables.sql
-- Created by `npm run new-migration -- jobs_drop_archived_blob_tables`
--
-- Option 3 backup-size reduction: remove three orphaned linear_job blob/snapshot
-- tables whose readers and writers were removed in linear-job commit 2f1e4df
-- (Zero-Crawl merge, 2026-12-17). Before dropping, all rows (5,013
-- company_source_records, 8,790 jobtrace_company_logos, 14
-- jobtrace_salary_insight_snapshots), their schema DDL, and the 8,617 cleared
-- /api/jobs/companies/<id>/logo URLs were verified and archived to the Railway
-- production media bucket under:
--   db-backup/archived-tables/linear_job-option3-20261223/
--
-- Also clear dead /api/jobs/companies/<id>/logo URLs on jobtrace_companies so
-- the Jobs UI falls back to bundled marks or initials instead of 404 requests.

UPDATE linear_job.jobtrace_companies
SET logo_url = ''
WHERE logo_url ~ '^/api/jobs/companies/[0-9a-f-]+/logo$';

-- allow-destructive: zero callers across linear-bits and linear-job since 2f1e4df; live rows archived to Railway media bucket under db-backup/archived-tables/linear_job-option3-20261223/
DROP TABLE IF EXISTS linear_job.company_source_records;
DROP TABLE IF EXISTS linear_job.jobtrace_company_logos;
DROP TABLE IF EXISTS linear_job.jobtrace_salary_insight_snapshots;
