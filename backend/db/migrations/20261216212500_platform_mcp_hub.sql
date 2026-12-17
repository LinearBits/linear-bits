-- Platform-wide LinearBits MCP server, OAuth 2.1 (DCR + CIMD), Personal Access Tokens,
-- External MCP Hub servers, and persistent MCP Audit Logs.

CREATE TABLE IF NOT EXISTS public.mcp_oauth_clients (
    client_id text PRIMARY KEY,
    client_name text NOT NULL CHECK (char_length(client_name) >= 1 AND char_length(client_name) <= 120),
    redirect_uris text[] NOT NULL CHECK (cardinality(redirect_uris) >= 1 AND cardinality(redirect_uris) <= 8),
    client_kind text NOT NULL DEFAULT 'dcr' CHECK (client_kind IN ('dcr', 'cimd')),
    metadata_url text NOT NULL DEFAULT '',
    logo_uri text NOT NULL DEFAULT '',
    client_uri text NOT NULL DEFAULT '',
    refreshed_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mcp_oauth_codes (
    code_hash text PRIMARY KEY,
    client_id text NOT NULL REFERENCES public.mcp_oauth_clients(client_id) ON DELETE CASCADE,
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    redirect_uri text NOT NULL,
    code_challenge text NOT NULL,
    scope text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mcp_oauth_codes_client_id_idx ON public.mcp_oauth_codes (client_id);
CREATE INDEX IF NOT EXISTS mcp_oauth_codes_profile_id_idx ON public.mcp_oauth_codes (profile_id);

CREATE TABLE IF NOT EXISTS public.mcp_oauth_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id text NOT NULL REFERENCES public.mcp_oauth_clients(client_id) ON DELETE CASCADE,
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    access_hash text NOT NULL UNIQUE,
    refresh_hash text UNIQUE,
    scope text NOT NULL,
    access_expires_at timestamp with time zone NOT NULL,
    refresh_expires_at timestamp with time zone,
    revoked_at timestamp with time zone,
    last_used_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_profile_idx ON public.mcp_oauth_tokens (profile_id, client_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_client_id_idx ON public.mcp_oauth_tokens (client_id);

CREATE TABLE IF NOT EXISTS public.mcp_personal_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(name) >= 1 AND char_length(name) <= 80),
    token_prefix text NOT NULL,
    token_hash text NOT NULL UNIQUE,
    scopes text[] NOT NULL CHECK (cardinality(scopes) >= 1),
    expires_at timestamp with time zone,
    last_used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mcp_personal_tokens_profile_idx ON public.mcp_personal_tokens (profile_id, created_at DESC) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.mcp_external_servers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (char_length(name) >= 1 AND char_length(name) <= 80),
    endpoint_url text NOT NULL CHECK (char_length(endpoint_url) >= 8 AND char_length(endpoint_url) <= 2048),
    auth_type text NOT NULL DEFAULT 'none' CHECK (auth_type IN ('none', 'bearer', 'headers')),
    secret_enc bytea,
    secret_hint text NOT NULL DEFAULT '',
    enabled boolean NOT NULL DEFAULT true,
    allow_in_coach boolean NOT NULL DEFAULT true,
    cached_tools jsonb NOT NULL DEFAULT '[]'::jsonb,
    cached_resources jsonb NOT NULL DEFAULT '[]'::jsonb,
    cached_prompts jsonb NOT NULL DEFAULT '[]'::jsonb,
    server_info jsonb NOT NULL DEFAULT '{}'::jsonb,
    last_status text NOT NULL DEFAULT '',
    last_error text NOT NULL DEFAULT '',
    last_synced_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mcp_external_servers_profile_idx ON public.mcp_external_servers (profile_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.mcp_audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    direction text NOT NULL CHECK (direction IN ('inbound', 'outbound', 'playground')),
    actor_name text NOT NULL DEFAULT '',
    method text NOT NULL,
    target text NOT NULL DEFAULT '',
    scope text NOT NULL DEFAULT '',
    ok boolean NOT NULL,
    error_code integer NOT NULL DEFAULT 0,
    error_summary text NOT NULL DEFAULT '',
    duration_ms integer NOT NULL DEFAULT 0,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mcp_audit_logs_profile_created_idx ON public.mcp_audit_logs (profile_id, created_at DESC);

-- Carry forward any existing Jobs-hosted OAuth grants seamlessly.
DO $$
BEGIN
    IF to_regclass('linear_job.jobtrace_oauth_clients') IS NOT NULL THEN
        INSERT INTO public.mcp_oauth_clients (client_id, client_name, redirect_uris, created_at)
        SELECT client_id, client_name, redirect_uris, created_at
        FROM linear_job.jobtrace_oauth_clients
        ON CONFLICT (client_id) DO NOTHING;
    END IF;
    IF to_regclass('linear_job.jobtrace_oauth_codes') IS NOT NULL THEN
        INSERT INTO public.mcp_oauth_codes (code_hash, client_id, profile_id, redirect_uri, code_challenge, scope, expires_at, created_at)
        SELECT code_hash, client_id, profile_id, redirect_uri, code_challenge, scope, expires_at, created_at
        FROM linear_job.jobtrace_oauth_codes
        ON CONFLICT (code_hash) DO NOTHING;
    END IF;
    IF to_regclass('linear_job.jobtrace_oauth_tokens') IS NOT NULL THEN
        INSERT INTO public.mcp_oauth_tokens (id, client_id, profile_id, access_hash, refresh_hash, scope, access_expires_at, refresh_expires_at, revoked_at, last_used_at, created_at)
        SELECT id, client_id, profile_id, access_hash, refresh_hash, scope, access_expires_at, refresh_expires_at, revoked_at, last_used_at, created_at
        FROM linear_job.jobtrace_oauth_tokens
        ON CONFLICT (id) DO NOTHING;
    END IF;
END
$$;

DO $$
DECLARE
    tbl text;
    sensitive_tables text[] := ARRAY[
        'public.mcp_oauth_codes',
        'public.mcp_oauth_tokens',
        'public.mcp_personal_tokens',
        'public.mcp_external_servers'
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
