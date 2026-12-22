-- Migration: 20261222200100_erp_user_roles_several_per_company.sql
-- A person can hold several roles in one company at once. The three indexes
-- that allowed one active assignment give way to one that keeps the same role
-- from being given to a person twice in the same place: a custom role counts
-- by its id, a built-in one by its name. The default assignment stays one per
-- person and workspace (idx_user_roles_default_auth_user_tenant_unique).
--
-- Any two active rows equal on the new key were already equal on the old ones,
-- so building it cannot fail on existing data. The release being replaced
-- names the company index in an ON CONFLICT (accepting an invitation to a
-- second company), which fails until the new one serves.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
DECLARE
    previous text := current_setting('lock_timeout');
BEGIN
    PERFORM set_config('lock_timeout', '3s', true);
    FOR attempt IN 1..20 LOOP
        BEGIN
            LOCK TABLE user_roles IN ACCESS EXCLUSIVE MODE;
            EXIT;
        EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
            IF attempt = 20 THEN
                RAISE;
            END IF;
            PERFORM pg_sleep(0.5);
        END;
    END LOOP;
    PERFORM set_config('lock_timeout', previous, true);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_user_roles_active_role_unique
        ON user_roles (auth_user_id, tenant_id, company_id, (COALESCE(NULLIF(role_id, ''), lower(role_type))))
        NULLS NOT DISTINCT
        WHERE auth_user_id IS NOT NULL AND auth_user_id <> ''
          AND deleted_at IS NULL AND COALESCE(is_active, true) = true;

    DROP INDEX IF EXISTS idx_user_roles_active_auth_user_company_unique;
    DROP INDEX IF EXISTS idx_user_roles_active_auth_user_tenant_unique;
    DROP INDEX IF EXISTS idx_user_roles_active_auth_user_global_unique;
END
$erp$;
