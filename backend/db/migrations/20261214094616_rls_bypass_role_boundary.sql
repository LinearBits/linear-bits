-- Migration: 20261214094616_rls_bypass_role_boundary.sql
-- Created by `npm run new-migration -- rls_bypass_role_boundary`
--
-- Tenant isolation no longer honours the app.bypass_rls setting. Every
-- tenant_isolation policy read
--
--   (current_setting('app.bypass_rls', true) = 'true')
--   OR (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
--
-- so any session, the runtime role's included, could see every tenant by
-- running SET app.bypass_rls = 'true'. Cross-tenant work now runs as a role
-- that bypasses row-level security itself: RLS_BYPASS_DATABASE_URL (a LOGIN
-- NOSUPERUSER BYPASSRLS role with DML only) for the platform pools, and the
-- schema owner (superuser or BYPASSRLS) for migrations, seeds, backups and the
-- SECURITY DEFINER functions it owns. FORCE ROW LEVEL SECURITY is untouched.
--
-- The policies are read from the catalog rather than listed here, so tables the
-- suite layout moved between schemas are found where they are. Only the exact
-- shape above is rewritten, in place with ALTER POLICY (name, command, roles and
-- permissiveness are kept); any other policy that mentions app.bypass_rls
-- aborts the migration with nothing changed.

DO $$
DECLARE
  shape constant text :=
    '^\(\(current_setting\(''app\.bypass_rls''::text, true\) = ''true''::text\) OR '
    || '\(([a-z_][a-z0-9_]*) = \(NULLIF\(current_setting\(''app\.tenant_id''::text, true\), ''''::text\)\)::uuid\)\)$';
  pol record;
  using_col text;
  check_col text;
  stmt text;
  rewritten integer := 0;
  blockers text;
BEGIN
  -- Every SECURITY DEFINER function runs as its owner, and some reached
  -- other tenants' rows through the caller's app.bypass_rls: personal tenant
  -- provisioning and profile sync set it, and the tenant reference and shared
  -- catalog validation triggers saw it. They keep working only when their
  -- owner bypasses row-level security, and later data migrations run as the
  -- current role.
  SELECT string_agg(DISTINCT r.rolname, ', ' ORDER BY r.rolname)
    INTO blockers
    FROM pg_roles r
   WHERE NOT (r.rolsuper OR r.rolbypassrls)
     AND (r.rolname = current_user
          OR r.oid IN (SELECT p.proowner
                         FROM pg_proc p
                         JOIN pg_namespace n ON n.oid = p.pronamespace
                        WHERE p.prosecdef
                          AND n.nspname <> 'information_schema'
                          AND n.nspname NOT LIKE 'pg\_%'));
  IF blockers IS NOT NULL THEN
    RAISE EXCEPTION 'role(s) % must bypass row-level security before tenant_isolation drops app.bypass_rls', blockers
      USING HINT = 'As a superuser: ALTER ROLE <owner> BYPASSRLS; the owner runs migrations, seeds and backups only.';
  END IF;

  FOR pol IN
    SELECT n.nspname AS schema_name, c.relname AS table_name, p.polname AS policy_name,
           pg_get_expr(p.polqual, p.polrelid) AS using_expr,
           pg_get_expr(p.polwithcheck, p.polrelid) AS check_expr
      FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE coalesce(pg_get_expr(p.polqual, p.polrelid), '') LIKE '%app.bypass_rls%'
        OR coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') LIKE '%app.bypass_rls%'
     ORDER BY 1, 2, 3
  LOOP
    using_col := substring(pol.using_expr FROM shape);
    IF pol.policy_name <> 'tenant_isolation' OR using_col IS NULL THEN
      RAISE EXCEPTION 'unexpected app.bypass_rls policy %.%.%: USING %', pol.schema_name, pol.table_name, pol.policy_name, pol.using_expr;
    END IF;
    stmt := format('ALTER POLICY tenant_isolation ON %I.%I USING (%I = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
                   pol.schema_name, pol.table_name, using_col);
    IF pol.check_expr IS NOT NULL THEN
      check_col := substring(pol.check_expr FROM shape);
      IF check_col IS NULL THEN
        RAISE EXCEPTION 'unexpected app.bypass_rls policy %.%.%: WITH CHECK %', pol.schema_name, pol.table_name, pol.policy_name, pol.check_expr;
      END IF;
      stmt := stmt || format(' WITH CHECK (%I = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', check_col);
    END IF;
    EXECUTE stmt;
    rewritten := rewritten + 1;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE coalesce(qual, '') LIKE '%bypass_rls%' OR coalesce(with_check, '') LIKE '%bypass_rls%'
  ) THEN
    RAISE EXCEPTION 'a policy still reads app.bypass_rls after the rewrite';
  END IF;
  RAISE NOTICE 'tenant_isolation: % policies no longer honour app.bypass_rls', rewritten;
END
$$;
