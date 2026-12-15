-- Migration: pad_session_access_to_member_tenant_rows
-- Created by `npm run new-migration -- pad_session_access_to_member_tenant_rows`
--
-- The Pad API's pool runs every connection as the system tenant
-- (app.tenant_id = kernel.system_tenant_id(), never app.bypass_rls), and it
-- scopes member data by owner_profile_id in SQL. The tables Pad brought into
-- crm_ops carry FORCE ROW LEVEL SECURITY with the suite policy
-- tenant_isolation, and Pad stamps some of their rows with the member's
-- personal tenant (scheduling event types, availability, bookings as
-- appointments, collab boards) so that the member's personal ERP workspace
-- sees its own rows. Under a runtime role that cannot bypass row-level
-- security (the NOSUPERUSER NOBYPASSRLS role scripts/docker/postgres-init-roles.sh
-- creates) tenant_isolation then hides those rows from Pad's own reads and
-- refuses its own inserts; a superuser role, as on Railway, never noticed.
--
-- This adds a second permissive policy, pad_platform_session, to every
-- Pad-origin table in crm_ops: a session running as the system tenant may read
-- and write those rows whatever tenant they carry. Policies are OR-ed, so
-- tenant_isolation keeps isolating ERP sessions (which run as an organization
-- or personal tenant), and crm_ops.appointments limits the grant to rows Pad
-- books (booking_origin <> 'erp') because the ERP shares that table. The
-- unified audit log, tickets and documents already carry the system tenant and
-- need nothing.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE OR REPLACE FUNCTION public.pad_platform_session() RETURNS boolean
  LANGUAGE sql STABLE PARALLEL SAFE
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid = kernel.system_tenant_id();
$$;
COMMENT ON FUNCTION public.pad_platform_session() IS
  'True while the session runs as the system tenant: the Pad API pool, which scopes member rows by owner_profile_id itself.';

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'calendly_event_types', 'calendly_availability_rules', 'calendly_availability_overrides',
    'calendly_calendar_connections', 'calendly_calendar_oauth_states',
    'calendly_booking_reminders', 'calendly_booking_outbox', 'calendly_booking_calendar_events',
    'collab_boards', 'collab_room_bans',
    'feedback_saved_replies', 'product_feedback_screenshots',
    'admin_feedback_digest_settings', 'admin_feedback_digest_deliveries'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS pad_platform_session ON crm_ops.%I', t);
    EXECUTE format(
      'CREATE POLICY pad_platform_session ON crm_ops.%I AS PERMISSIVE FOR ALL USING (public.pad_platform_session()) WITH CHECK (public.pad_platform_session())',
      t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS pad_platform_session ON crm_ops.appointments;
CREATE POLICY pad_platform_session ON crm_ops.appointments AS PERMISSIVE FOR ALL
  USING (public.pad_platform_session() AND booking_origin <> 'erp')
  WITH CHECK (public.pad_platform_session() AND booking_origin <> 'erp');
