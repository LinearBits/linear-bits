-- Migration: 20261222200200_erp_user_role_branches.sql
-- A role can be given for some branches of a company only.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE user_roles
        ADD COLUMN IF NOT EXISTS warehouse_ids text[] NOT NULL DEFAULT '{}'::text[];

    COMMENT ON COLUMN user_roles.warehouse_ids IS
        'Branches (warehouse IDs) this assignment is limited to. Empty means every branch of the company.';
END
$erp$;
