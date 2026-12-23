-- Migration: 20261223060200_erp_loyalty_customer_rules.sql
--
-- What a loyalty program does when a customer record changes:
--   welcome_points            points a new customer starts with (0: none)
--   block_archive_with_points refuse to archive a customer who still has points
-- Both are off for every program that exists.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE loyalty_programs
        ADD COLUMN IF NOT EXISTS welcome_points numeric(14, 4) DEFAULT 0 NOT NULL,
        ADD COLUMN IF NOT EXISTS block_archive_with_points boolean DEFAULT false NOT NULL;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'loyalty_programs'::regclass AND conname = 'loyalty_programs_welcome_points_check'
    ) THEN
        ALTER TABLE loyalty_programs
            ADD CONSTRAINT loyalty_programs_welcome_points_check CHECK (welcome_points >= 0) NOT VALID;
        ALTER TABLE loyalty_programs VALIDATE CONSTRAINT loyalty_programs_welcome_points_check;
    END IF;
END
$erp$;
