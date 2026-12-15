-- Migration: 20261214204332_rls_and_role_hardening.sql
-- Created by `npm run new-migration -- rls_and_role_hardening`
--
-- 1. Enable and force row-level security on public.interview_sessions and
--    ml.predictions with strict tenant_isolation plus pad_platform_session.
-- 2. Revoke SELECT from ml_readonly on authentication, credential, OAuth, and
--    personal-secret tables while keeping analytical/ML access intact.
-- 3. Harden personal-tenant provisioning triggers: remove dead bypass GUC
--    writes and refuse re-claiming soft-deleted or inactive personal tenants.

-- 1. Row-level security on public.interview_sessions and ml.predictions.
DO $$
BEGIN
    IF to_regclass('public.interview_sessions') IS NOT NULL THEN
        ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.interview_sessions FORCE ROW LEVEL SECURITY;

        DROP POLICY IF EXISTS tenant_isolation ON public.interview_sessions;
        CREATE POLICY tenant_isolation ON public.interview_sessions
            AS PERMISSIVE FOR ALL
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
            WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

        DROP POLICY IF EXISTS pad_platform_session ON public.interview_sessions;
        CREATE POLICY pad_platform_session ON public.interview_sessions
            AS PERMISSIVE FOR ALL
            USING (public.pad_platform_session())
            WITH CHECK (public.pad_platform_session());
    END IF;

    IF to_regclass('ml.predictions') IS NOT NULL THEN
        ALTER TABLE ml.predictions ENABLE ROW LEVEL SECURITY;
        ALTER TABLE ml.predictions FORCE ROW LEVEL SECURITY;

        DROP POLICY IF EXISTS tenant_isolation ON ml.predictions;
        CREATE POLICY tenant_isolation ON ml.predictions
            AS PERMISSIVE FOR ALL
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
            WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

        DROP POLICY IF EXISTS pad_platform_session ON ml.predictions;
        CREATE POLICY pad_platform_session ON ml.predictions
            AS PERMISSIVE FOR ALL
            USING (public.pad_platform_session())
            WITH CHECK (public.pad_platform_session());

        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
            DROP POLICY IF EXISTS ml_service_access ON ml.predictions;
            CREATE POLICY ml_service_access ON ml.predictions
                AS PERMISSIVE FOR ALL TO ml_readonly
                USING (true)
                WITH CHECK (true);
        END IF;
    END IF;
END
$$;

-- 2. Strip ml_readonly SELECT privileges on secret, credential, and auth tables.
DO $$
DECLARE
    tbl text;
    sensitive_tables text[] := ARRAY[
        'public.profiles',
        'public.auth_identities',
        'public.password_reset_tokens',
        'public.email_verification_tokens',
        'public.phone_otp_challenges',
        'public.web3_auth_challenges',
        'public.profile_ai_integrations',
        'public.profile_storage_integrations',
        'public.extension_account_storage',
        'kernel.users',
        'kernel.user_sessions',
        'kernel.api_keys',
        'kernel.api_tokens',
        'kernel.refresh_tokens',
        'kernel.sso_configs',
        'crm_ops.calendly_calendar_connections',
        'crm_ops.calendly_calendar_oauth_states',
        'linear_job.jobtrace_ai_apply_settings',
        'linear_job.jobtrace_extension_tokens',
        'linear_job.jobtrace_oauth_tokens',
        'linear_job.jobtrace_oauth_codes'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        FOREACH tbl IN ARRAY sensitive_tables LOOP
            IF to_regclass(tbl) IS NOT NULL THEN
                EXECUTE format('REVOKE SELECT ON TABLE %s FROM ml_readonly', tbl);
            END IF;
        END LOOP;
    END IF;
END
$$;

-- 3. Harden personal tenant provisioning triggers: rely on SECURITY DEFINER
--    owner privileges rather than removed session GUCs, and refuse re-claiming
--    soft-deleted or inactive personal tenants.
CREATE OR REPLACE FUNCTION public.provision_personal_tenant_before() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = pg_catalog, public, pg_temp
    AS $$
DECLARE
    new_tid uuid;
    ws_name text;
    ws_code text;
    erp_schema text;
BEGIN
    IF NEW.is_anonymous THEN
        IF NEW.personal_tenant_id IS NULL THEN
            NEW.personal_tenant_id := kernel.system_tenant_id();
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.personal_tenant_id IS NULL OR NEW.personal_tenant_id = kernel.system_tenant_id() THEN
        new_tid := gen_random_uuid();
        ws_name := COALESCE(NULLIF(btrim(NEW.display_name), ''), 'Personal Workspace');
        ws_code := 'personal-' || substr(replace(new_tid::text, '-', ''), 1, 12);
        erp_schema := CASE WHEN to_regclass('kernel.tenants') IS NULL THEN 'public' ELSE 'kernel' END;
        EXECUTE format(
            'INSERT INTO %I.tenants (id, name, code, tenant_type, is_active)
             VALUES ($1, $2, $3, ''personal'', true)
             ON CONFLICT (id) DO NOTHING',
            erp_schema
        ) USING new_tid, ws_name, ws_code;
        EXECUTE format(
            'INSERT INTO %I.companies (id, tenant_id, name, code, is_active, currency)
             VALUES ($1, $2, $3, ''PERSONAL'', true, ''USD'')
             ON CONFLICT (id) DO NOTHING',
            erp_schema
        ) USING new_tid::text, new_tid, ws_name;
        NEW.personal_tenant_id := new_tid;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.provision_personal_tenant_after() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = pg_catalog, public, pg_temp
    AS $$
DECLARE
    erp_schema text;
BEGIN
    IF NOT NEW.is_anonymous AND NEW.personal_tenant_id <> kernel.system_tenant_id() THEN
        erp_schema := CASE WHEN to_regclass('kernel.tenants') IS NULL THEN 'public' ELSE 'kernel' END;
        EXECUTE format(
            'UPDATE %I.tenants
                SET owner_profile_id = $1, updated_at = now()
              WHERE id = $2
                AND tenant_type = ''personal''
                AND owner_profile_id IS NULL
                AND is_active = true
                AND deleted_at IS NULL',
            erp_schema
        ) USING NEW.id, NEW.personal_tenant_id;
    END IF;
    RETURN NULL;
END;
$$;
