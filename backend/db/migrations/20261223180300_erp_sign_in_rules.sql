-- Migration: 20261223180300_erp_sign_in_rules.sql
--
-- A workspace can say how people must have signed in to LinearBits to open it,
-- and how long that sign-in counts. Both are empty until an owner sets them: any
-- way of signing in, for as long as LinearBits keeps the session.
--
-- The app's Google or GitHub sign-in ends in a one-time code. The code now
-- remembers which of the two it was, so the session it opens can say so.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    IF to_regclass('tenant_erp_security') IS NOT NULL THEN
        ALTER TABLE tenant_erp_security ADD COLUMN IF NOT EXISTS sign_in_methods text[];
        ALTER TABLE tenant_erp_security ADD COLUMN IF NOT EXISTS max_session_hours integer;
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
             WHERE conname = 'tenant_erp_security_max_session_hours_check'
               AND conrelid = to_regclass('tenant_erp_security')
        ) THEN
            ALTER TABLE tenant_erp_security ADD CONSTRAINT tenant_erp_security_max_session_hours_check
                CHECK (max_session_hours IS NULL OR max_session_hours BETWEEN 1 AND 720);
        END IF;
    END IF;
END $$;

ALTER TABLE public.auth_native_exchange_codes ADD COLUMN IF NOT EXISTS sign_in_method text;
