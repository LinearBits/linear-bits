-- Migration: 20261223170300_erp_api_key_limits.sql
--
-- Every API key had the same budget of requests a minute, the server's. A key can
-- now have a smaller one of its own; empty means the server's, as before.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    ALTER TABLE company_api_keys ADD COLUMN IF NOT EXISTS rate_limit_per_min integer;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'company_api_keys'::regclass AND conname = 'company_api_keys_rate_limit_per_min_check'
    ) THEN
        ALTER TABLE company_api_keys
            ADD CONSTRAINT company_api_keys_rate_limit_per_min_check CHECK (rate_limit_per_min > 0);
    END IF;
END $$;
