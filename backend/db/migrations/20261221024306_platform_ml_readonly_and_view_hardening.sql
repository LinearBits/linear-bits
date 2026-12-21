-- Migration: 20261221024306_platform_ml_readonly_and_view_hardening.sql
--
-- 1. Fix broken ml_readonly revocations from 20261214204332_rls_and_role_hardening.sql
--    (which referenced non-existent table names) and revoke SELECT from
--    ml_readonly on all live session, token, OAuth, API-key, invitation, and
--    ephemeral secret tables.
-- 2. Drop ALTER DEFAULT PRIVILEGES ... GRANT SELECT ON TABLES TO ml_readonly on
--    operational schemas so future sensitive tables are not auto-exposed.
--    Note: ml.predictions retains its ml_service_access policy because
--    ../linear-erp/ml/services/erp still writes prediction outputs via that role.
-- 3. Set security_invoker = true on billing.unified_revenue_ledger and
--    linear_job.jobtrace_board_employers so caller RLS applies.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
DECLARE
    tbl text;
    s text;
    sensitive_tables text[] := ARRAY[
        'public.sessions',
        'public.email_activation_tokens',
        'public.auth_otp_challenges',
        'public.auth_siwe_challenges',
        'public.auth_native_exchange_codes',
        'public.auth_oauth_states',
        'public.profile_storage_oauth_states',
        'public.comp_invitations',
        'public.pos_ephemeral_kv',
        'commerce.pos_ephemeral_kv',
        'public.mcp_audit_logs',
        'public.mcp_oauth_clients',
        'public.mcp_oauth_codes',
        'public.mcp_oauth_tokens',
        'public.mcp_personal_tokens',
        'public.password_reset_tokens',
        'kernel.company_api_keys',
        'kernel.auth_tokens',
        'kernel.auth_totp_used_steps',
        'kernel.approval_token_nonces',
        'kernel.company_invitations',
        'kernel.stripe_payment_methods'
    ];
    operational_schemas text[] := ARRAY[
        'public', 'kernel', 'commerce', 'supply', 'finance',
        'people', 'crm_ops', 'analytics', 'automation'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        FOREACH tbl IN ARRAY sensitive_tables LOOP
            IF to_regclass(tbl) IS NOT NULL THEN
                EXECUTE format('REVOKE SELECT ON TABLE %s FROM ml_readonly', tbl);
            END IF;
        END LOOP;

        FOREACH s IN ARRAY operational_schemas LOOP
            IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = s) THEN
                EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE SELECT ON TABLES FROM ml_readonly', s);
            END IF;
        END LOOP;
    END IF;

    IF to_regclass('billing.unified_revenue_ledger') IS NOT NULL THEN
        EXECUTE 'ALTER VIEW billing.unified_revenue_ledger SET (security_invoker = true)';
    END IF;

    IF to_regclass('linear_job.jobtrace_board_employers') IS NOT NULL THEN
        EXECUTE 'ALTER VIEW linear_job.jobtrace_board_employers SET (security_invoker = true)';
    END IF;
END
$$;
