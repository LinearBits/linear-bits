-- Migration: 20261213201013_erp_job_applications_employee_per_posting.sql
-- Created by `npm run new-migration -- erp_job_applications_employee_per_posting`
--
-- Hiring an internal candidate reuses their employee record. The old index let
-- an employee carry only one application ever, so a member of staff hired
-- through an earlier application, or holding offers on two postings, could
-- not be hired again. An employee is now hired at most once per posting.
--
-- The table is written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout, inside a DO block because sqlc cannot resolve an unqualified suite
-- table (see docs/DATABASE.md).

DO $erp$
BEGIN
    DROP INDEX IF EXISTS uq_job_applications_employee;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_job_applications_posting_employee
        ON job_applications USING btree (job_posting_id, employee_id)
        WHERE employee_id IS NOT NULL;
END
$erp$;
