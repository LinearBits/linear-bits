-- Migration: 20261222200300_erp_invitation_roles.sql
-- An invitation can give several roles, custom ones and branch limits
-- included. `role` stays the strongest of them.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE company_invitations
        ADD COLUMN IF NOT EXISTS roles jsonb NOT NULL DEFAULT '[]'::jsonb;

    COMMENT ON COLUMN company_invitations.roles IS
        'Roles given on acceptance: [{role_type, role_id, role_name, warehouse_ids}]. Empty means the single role in `role`.';
END
$erp$;
