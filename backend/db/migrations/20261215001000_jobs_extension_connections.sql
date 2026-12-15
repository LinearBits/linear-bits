-- Migration: 20261215001000_jobs_extension_connections.sql
-- Job Companion connection lifecycle:
-- 1. Extension tokens record the client version and build that last used
--    them. A rotated token points at its replacement and keeps working only
--    for its short grace period.
-- 2. Single-use pairing codes, stored only as a hash, that the extension
--    redeems for a token.
-- 3. Applications and their timeline events record which extension
--    connection wrote them. Their foreign keys start NOT VALID: the scans
--    that validate them (20261215001100) and the indexes on the new columns
--    (20261215001200, 20261215001300) run in later files, so this file's
--    ACCESS EXCLUSIVE locks on those large tables last only for metadata
--    changes.

-- 1. Extension tokens: client version/build and rotation.
ALTER TABLE linear_job.jobtrace_extension_tokens
  ADD COLUMN IF NOT EXISTS client_version text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS client_build text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rotated_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS replaced_by uuid;

ALTER TABLE linear_job.jobtrace_extension_tokens
  DROP CONSTRAINT IF EXISTS jobtrace_extension_tokens_client_version_check;
ALTER TABLE linear_job.jobtrace_extension_tokens
  ADD CONSTRAINT jobtrace_extension_tokens_client_version_check CHECK (length(client_version) <= 32);

ALTER TABLE linear_job.jobtrace_extension_tokens
  DROP CONSTRAINT IF EXISTS jobtrace_extension_tokens_client_build_check;
ALTER TABLE linear_job.jobtrace_extension_tokens
  ADD CONSTRAINT jobtrace_extension_tokens_client_build_check CHECK (
    client_build = ANY (ARRAY[''::text, 'store'::text, 'dev'::text, 'workspace'::text, 'worker'::text])
  );

ALTER TABLE linear_job.jobtrace_extension_tokens
  DROP CONSTRAINT IF EXISTS jobtrace_extension_tokens_replaced_by_fkey;
ALTER TABLE linear_job.jobtrace_extension_tokens
  ADD CONSTRAINT jobtrace_extension_tokens_replaced_by_fkey
  FOREIGN KEY (replaced_by) REFERENCES linear_job.jobtrace_extension_tokens(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS jobtrace_extension_tokens_replaced_by_idx
  ON linear_job.jobtrace_extension_tokens (replaced_by)
  WHERE replaced_by IS NOT NULL;

-- The live-connection cap counts and evicts these rows.
CREATE INDEX IF NOT EXISTS jobtrace_extension_tokens_profile_live_idx
  ON linear_job.jobtrace_extension_tokens (profile_id, last_used_at)
  WHERE revoked_at IS NULL AND rotated_at IS NULL;

-- 2. Pairing codes: 8 Crockford base32 characters, single use, 60 seconds.
CREATE TABLE IF NOT EXISTS linear_job.jobtrace_extension_pairing_codes (
  code_hash text NOT NULL,
  profile_id uuid NOT NULL,
  name text NOT NULL DEFAULT '',
  scopes text[] NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  redeemed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT jobtrace_extension_pairing_codes_pkey PRIMARY KEY (code_hash),
  CONSTRAINT jobtrace_extension_pairing_codes_code_hash_check CHECK (length(code_hash) = 64),
  CONSTRAINT jobtrace_extension_pairing_codes_scopes_check CHECK (cardinality(scopes) > 0),
  CONSTRAINT jobtrace_extension_pairing_codes_profile_id_fkey FOREIGN KEY (profile_id)
    REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS jobtrace_extension_pairing_codes_profile_id_idx
  ON linear_job.jobtrace_extension_pairing_codes (profile_id);

CREATE INDEX IF NOT EXISTS jobtrace_extension_pairing_codes_expires_at_idx
  ON linear_job.jobtrace_extension_pairing_codes (expires_at);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
        REVOKE SELECT ON TABLE linear_job.jobtrace_extension_pairing_codes FROM ml_readonly;
    END IF;
END
$$;

-- 3. Device attribution: the connection that last wrote an application, and
--    the connection behind each timeline event it recorded.
ALTER TABLE linear_job.jobtrace_applications
  ADD COLUMN IF NOT EXISTS last_extension_token_id uuid;

ALTER TABLE linear_job.jobtrace_applications
  DROP CONSTRAINT IF EXISTS jobtrace_applications_last_extension_token_id_fkey;
ALTER TABLE linear_job.jobtrace_applications
  ADD CONSTRAINT jobtrace_applications_last_extension_token_id_fkey
  FOREIGN KEY (last_extension_token_id) REFERENCES linear_job.jobtrace_extension_tokens(id) ON DELETE SET NULL
  NOT VALID;

ALTER TABLE linear_job.jobtrace_application_events
  ADD COLUMN IF NOT EXISTS extension_token_id uuid;

ALTER TABLE linear_job.jobtrace_application_events
  DROP CONSTRAINT IF EXISTS jobtrace_application_events_extension_token_id_fkey;
ALTER TABLE linear_job.jobtrace_application_events
  ADD CONSTRAINT jobtrace_application_events_extension_token_id_fkey
  FOREIGN KEY (extension_token_id) REFERENCES linear_job.jobtrace_extension_tokens(id) ON DELETE SET NULL
  NOT VALID;
