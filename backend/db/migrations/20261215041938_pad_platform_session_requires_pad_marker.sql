-- Migration: 20261215041938_pad_platform_session_requires_pad_marker.sql
-- Created by `npm run new-migration -- pad_platform_session_requires_pad_marker`
--
-- public.pad_platform_session() backs the permissive policy pad_platform_session
-- on the Pad-origin crm_ops tables, public.interview_sessions and ml.predictions:
-- it lets the Pad API read and write rows it stamped with a member's personal
-- tenant. It was true for any session whose app.tenant_id is the system tenant,
-- and the embedded ERP shares the pool, so an ERP request scoped to the system
-- tenant (a platform admin who selects it, or an account homed there) read
-- every tenant's rows in those tables, calendar OAuth tokens included.
--
-- The host now marks its pool's connections with app.pad_session = 'on'
-- (database.applyPoolConfig), and the ERP clears that marker whenever it pins
-- or clears a tenant and RESETs it on release. The function also requires the
-- marker, so only Pad's own queries get the cross-tenant grant.

SET search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE OR REPLACE FUNCTION public.pad_platform_session() RETURNS boolean
  LANGUAGE sql STABLE PARALLEL SAFE
AS $$
  SELECT COALESCE(current_setting('app.pad_session', true), '') = 'on'
     AND NULLIF(current_setting('app.tenant_id', true), '')::uuid = kernel.system_tenant_id();
$$;
COMMENT ON FUNCTION public.pad_platform_session() IS
  'True while the Pad API runs its own queries: the connection carries app.pad_session = on (set by the host pool, cleared by ERP requests) and the system tenant. Pad scopes member rows by owner_profile_id itself.';
