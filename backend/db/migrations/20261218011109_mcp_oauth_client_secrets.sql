-- Migration: 20261218011109_mcp_oauth_client_secrets.sql
-- Created by `npm run new-migration -- mcp_oauth_client_secrets`

-- Support confidential DCR OAuth clients (client_secret_basic / client_secret_post)
-- alongside public PKCE clients (none) and CIMD clients.

ALTER TABLE public.mcp_oauth_clients
    ADD COLUMN IF NOT EXISTS token_endpoint_auth_method text NOT NULL DEFAULT 'none';

ALTER TABLE public.mcp_oauth_clients
    ADD COLUMN IF NOT EXISTS client_secret_hash text NOT NULL DEFAULT '';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'mcp_oauth_clients_auth_method_check'
          AND conrelid = 'public.mcp_oauth_clients'::regclass
    ) THEN
        ALTER TABLE public.mcp_oauth_clients
            ADD CONSTRAINT mcp_oauth_clients_auth_method_check
            CHECK (token_endpoint_auth_method IN ('none', 'client_secret_post', 'client_secret_basic'));
    END IF;

    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        REVOKE SELECT ON TABLE public.mcp_oauth_clients FROM ml_readonly;
    END IF;
END
$$;
