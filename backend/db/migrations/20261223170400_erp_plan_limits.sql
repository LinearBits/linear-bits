-- Migration: 20261223170400_erp_plan_limits.sql
--
-- A platform plan said which apps a workspace gets and nothing about how much of
-- it. A plan can now cap people, companies and tills. Empty means no cap, and is
-- what every plan has until the operator sets one.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
DECLARE
    col text;
BEGIN
    FOREACH col IN ARRAY ARRAY['people_limit', 'company_limit', 'till_limit'] LOOP
        EXECUTE format('ALTER TABLE platform_plans ADD COLUMN IF NOT EXISTS %I integer', col);
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'platform_plans'::regclass AND conname = 'platform_plans_' || col || '_check'
        ) THEN
            EXECUTE format('ALTER TABLE platform_plans ADD CONSTRAINT %I CHECK (%I > 0)', 'platform_plans_' || col || '_check', col);
        END IF;
    END LOOP;
END $$;
