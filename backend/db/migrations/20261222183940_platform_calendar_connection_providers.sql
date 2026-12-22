-- Migration: 20261222183940_platform_calendar_connection_providers.sql
-- Created by `npm run new-migration -- platform_calendar_connection_providers`
--
-- Scheduling's calendar connection becomes one row per provider instead of one
-- Google row per member, and copies the member's availability as well as their
-- meetings.
--
-- The release still serving while this runs saves a connection with
-- `on conflict (profile_id)`, which the new key no longer answers: connecting a
-- calendar fails there until the new release takes over. Reading, syncing and
-- disconnecting keep working.

ALTER TABLE crm_ops.calendly_calendar_connections
  DROP CONSTRAINT IF EXISTS calendly_calendar_connections_provider_check;
ALTER TABLE crm_ops.calendly_calendar_connections
  DROP CONSTRAINT IF EXISTS calendly_calendar_connections_provider_format_check;
ALTER TABLE crm_ops.calendly_calendar_connections
  ADD CONSTRAINT calendly_calendar_connections_provider_format_check
  CHECK (provider ~ '^[a-z][a-z0-9_]{1,31}$');

ALTER TABLE crm_ops.calendly_calendar_connections
  DROP CONSTRAINT IF EXISTS calendly_calendar_connections_pkey;
ALTER TABLE crm_ops.calendly_calendar_connections
  ADD CONSTRAINT calendly_calendar_connections_pkey PRIMARY KEY (profile_id, provider);

-- Rows that exist now were connected for meetings only, so availability stays
-- off for them; the default is on for every later connection.
ALTER TABLE crm_ops.calendly_calendar_connections
  ADD COLUMN IF NOT EXISTS sync_availability boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS availability_calendar_id text NOT NULL DEFAULT 'primary'
    CHECK (length(availability_calendar_id) >= 1 AND length(availability_calendar_id) <= 512),
  ADD COLUMN IF NOT EXISTS availability_synced_at timestamptz,
  ADD COLUMN IF NOT EXISTS availability_sync_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS availability_sync_locked_until timestamptz,
  ADD COLUMN IF NOT EXISTS availability_sync_attempts integer NOT NULL DEFAULT 0
    CHECK (availability_sync_attempts >= 0);
ALTER TABLE crm_ops.calendly_calendar_connections
  ALTER COLUMN sync_availability SET DEFAULT true;
COMMENT ON COLUMN crm_ops.calendly_calendar_connections.availability_sync_due_at IS
  'When the availability copy is next due; NULL while the calendar matches. Every availability write sets it, so many edits make one sync.';

CREATE INDEX IF NOT EXISTS idx_calendly_calendar_connections_availability_due
  ON crm_ops.calendly_calendar_connections (availability_sync_due_at)
  WHERE availability_sync_due_at IS NOT NULL;

ALTER TABLE crm_ops.calendly_calendar_oauth_states
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'google';

-- Which event in a connected calendar holds which LinearBits record.
CREATE TABLE IF NOT EXISTS crm_ops.calendly_calendar_links (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('booking', 'availability')),
  source_key text NOT NULL CHECK (length(source_key) >= 1 AND length(source_key) <= 200),
  tenant_id uuid NOT NULL DEFAULT kernel.system_tenant_id() REFERENCES kernel.tenants(id),
  account_email text NOT NULL,
  calendar_id text NOT NULL,
  event_id text NOT NULL,
  fingerprint text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, provider, kind, source_key)
);
CREATE INDEX IF NOT EXISTS idx_calendly_calendar_links_tenant
  ON crm_ops.calendly_calendar_links (tenant_id);
COMMENT ON COLUMN crm_ops.calendly_calendar_links.fingerprint IS
  'Hash of the event as last written, so an unchanged event is not sent again.';

ALTER TABLE crm_ops.calendly_calendar_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_ops.calendly_calendar_links FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON crm_ops.calendly_calendar_links;
CREATE POLICY tenant_isolation ON crm_ops.calendly_calendar_links
  USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));
DROP POLICY IF EXISTS pad_platform_session ON crm_ops.calendly_calendar_links;
CREATE POLICY pad_platform_session ON crm_ops.calendly_calendar_links AS PERMISSIVE FOR ALL
  USING (public.pad_platform_session()) WITH CHECK (public.pad_platform_session());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ml_readonly') THEN
    REVOKE SELECT ON TABLE crm_ops.calendly_calendar_links FROM ml_readonly;
  END IF;
END
$$;

-- crm_ops.calendly_booking_calendar_events held this for bookings alone. The
-- release still serving writes it, so it is dropped in a later migration.
INSERT INTO crm_ops.calendly_calendar_links
  (profile_id, provider, kind, source_key, tenant_id, account_email, calendar_id, event_id, updated_at)
SELECT a.owner_profile_id, 'google', 'booking', e.booking_id, e.tenant_id, e.account_email, e.calendar_id, e.event_id, e.updated_at
FROM crm_ops.calendly_booking_calendar_events e
JOIN crm_ops.appointments a ON a.id = e.booking_id
WHERE a.owner_profile_id IS NOT NULL
ON CONFLICT (profile_id, provider, kind, source_key) DO NOTHING;
