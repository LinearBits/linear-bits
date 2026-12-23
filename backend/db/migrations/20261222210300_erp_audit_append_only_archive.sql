-- Migration: 20261222210300_erp_audit_append_only_archive.sql
--
-- The audit log says who changed what, but any code that runs as the server
-- could change or delete its rows, and every row was deleted after a year. This
-- migration:
--
-- 1. Refuses UPDATE and DELETE on audit_logs to every role but the one that owns
--    the table (OWNER_DATABASE_URL: migrations, backups and the functions
--    below). The server's own roles can still blank a person's details when an
--    account is erased; they cannot put anything in their place.
-- 2. Adds audit_logs_archive, which holds old rows away from the live table,
--    under the same rules, and audit_log_history, a view over both.
-- 3. Keeps rows for seven years unless the workspace chose another period
--    (tenants.audit_retention_days), never less than one year.
--    cleanup_old_audit_logs keeps its name and follows the same rule.
--
-- A session setting would not do for 1: any statement that could delete a row
-- could also turn the setting on (see 20261214094616_rls_bypass_role_boundary).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    ALTER TABLE tenants ADD COLUMN IF NOT EXISTS audit_retention_days integer;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
                    WHERE conrelid = 'tenants'::regclass AND conname = 'tenants_audit_retention_days_check') THEN
        ALTER TABLE tenants ADD CONSTRAINT tenants_audit_retention_days_check
            CHECK (audit_retention_days IS NULL OR audit_retention_days BETWEEN 365 AND 36500);
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS audit_logs_archive (
    id                 text NOT NULL PRIMARY KEY,
    company_id         text,
    tenant_id          uuid NOT NULL,
    actor_id           text,
    action             text,
    entity_name        text,
    entity_id          text,
    metadata           jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at         timestamptz NOT NULL,
    updated_at         timestamptz NOT NULL,
    deleted_at         timestamptz,
    created_by_id      text,
    created_by         text,
    is_sample          boolean NOT NULL DEFAULT false,
    severity           text,
    error_message      text,
    user_email         text,
    role_type          text,
    resource           text,
    user_name          text,
    changes            jsonb NOT NULL DEFAULT '{}'::jsonb,
    session_id         text,
    ip_address         text,
    entity_type        text,
    user_id            text,
    role_id            text,
    resource_action    text,
    request_id         text,
    user_agent         text,
    status             text,
    permission_changes jsonb NOT NULL DEFAULT '{}'::jsonb,
    version            bigint NOT NULL DEFAULT 1,
    impersonator_id    text,
    impersonator_role  text,
    archived           boolean NOT NULL DEFAULT false,
    archived_at        timestamptz,
    archived_by_id     text,
    archive_reason     text,
    plugin_id          text,
    seq_id             bigint NOT NULL,
    source_domain      text NOT NULL,
    actor_profile_id   uuid,
    actor_email        text,
    actor_role         text,
    record_id          text,
    summary            text,
    before_json        jsonb,
    after_json         jsonb,
    CONSTRAINT audit_logs_archive_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT audit_logs_archive_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT audit_logs_archive_actor_profile_id_fkey FOREIGN KEY (actor_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL,
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies(tenant_id, id)
);

-- Erasing an account clears both tables by name, also on a server where the ERP
-- is off and never moves its new tables to their schemas. So the archive starts
-- where audit_logs is.
DO $$
DECLARE
    home regnamespace := (SELECT relnamespace FROM pg_class WHERE oid = 'audit_logs'::regclass);
BEGIN
    IF to_regclass('public.audit_logs_archive') IS NOT NULL AND home <> 'public'::regnamespace THEN
        EXECUTE format('ALTER TABLE public.audit_logs_archive SET SCHEMA %s', home);
    END IF;
END
$$;

ALTER TABLE audit_logs_archive ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs_archive FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON audit_logs_archive;
CREATE POLICY tenant_isolation ON audit_logs_archive
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

CREATE INDEX IF NOT EXISTS audit_logs_archive_tenant_time_idx ON audit_logs_archive (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_archive_tenant_company_time_idx ON audit_logs_archive (tenant_id, company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_archive_company_time_idx ON audit_logs_archive (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_archive_created_idx ON audit_logs_archive (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_archive_actor_profile_idx ON audit_logs_archive (actor_profile_id) WHERE actor_profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS audit_logs_archive_entity_idx ON audit_logs_archive (entity_id, created_at DESC);

-- What may change on an audit row, for both tables. A retained row still loses
-- the details of a person whose account is erased (the actor's addresses, and
-- the copy of a comment a moderator acted on); nothing else about it moves.
CREATE OR REPLACE FUNCTION public.audit_logs_append_only() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'pg_temp'
AS $$
DECLARE
    erasable constant text[] := ARRAY['actor_profile_id', 'actor_email', 'user_email', 'user_name', 'ip_address', 'user_agent'];
    copied constant text[] := ARRAY['before_json', 'after_json'];
    was jsonb;
    now_is jsonb;
    col text;
BEGIN
    IF pg_has_role(current_user, (SELECT relowner FROM pg_class WHERE oid = TG_RELID), 'USAGE') THEN
        RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'audit log entries cannot be deleted'
            USING ERRCODE = 'insufficient_privilege',
                  HINT = 'Old entries leave through archive_audit_logs and purge_audit_logs.';
    END IF;

    was := to_jsonb(OLD);
    now_is := to_jsonb(NEW);
    IF (now_is - erasable - copied) IS DISTINCT FROM (was - erasable - copied) THEN
        RAISE EXCEPTION 'audit log entries cannot be changed' USING ERRCODE = 'insufficient_privilege';
    END IF;
    FOREACH col IN ARRAY erasable LOOP
        IF (now_is -> col) <> 'null'::jsonb AND (now_is -> col) <> (was -> col) THEN
            RAISE EXCEPTION 'audit log entries cannot be changed: % can only be cleared', col
                USING ERRCODE = 'insufficient_privilege';
        END IF;
    END LOOP;
    FOREACH col IN ARRAY copied LOOP
        IF (now_is -> col) <> (was -> col)
           AND NOT (OLD.resource = 'orbit_comments'
                    AND jsonb_typeof(now_is -> col) = 'object'
                    AND (was -> col) @> (now_is -> col)) THEN
            RAISE EXCEPTION 'audit log entries cannot be changed: %', col USING ERRCODE = 'insufficient_privilege';
        END IF;
    END LOOP;
    RETURN NEW;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'audit_logs'::regclass AND tgname = 'audit_logs_append_only') THEN
        CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
            FOR EACH ROW EXECUTE FUNCTION public.audit_logs_append_only();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'audit_logs_archive'::regclass AND tgname = 'audit_logs_append_only') THEN
        CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs_archive
            FOR EACH ROW EXECUTE FUNCTION public.audit_logs_append_only();
    END IF;
END
$$;

-- Moves up to batch_size of the oldest rows past older_than_days into the
-- archive and returns how many moved. The columns come from the catalog, so a
-- column added to audit_logs and forgotten here stops the move, not the record.
CREATE OR REPLACE FUNCTION public.archive_audit_logs(older_than_days integer, batch_size integer DEFAULT 1000)
    RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'pg_temp'
AS $$
DECLARE
    cols text;
    moved integer;
BEGIN
    IF older_than_days IS NULL OR older_than_days < 1 OR batch_size IS NULL OR batch_size < 1 THEN
        RAISE EXCEPTION 'archive_audit_logs needs an age in days and a batch size above zero';
    END IF;
    SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO cols
      FROM pg_attribute
     WHERE attrelid = 'audit_logs'::regclass AND attnum > 0 AND NOT attisdropped;
    EXECUTE format(
        'WITH old AS (
             SELECT id FROM audit_logs
              WHERE created_at < now() - make_interval(days => $1)
              ORDER BY created_at LIMIT $2 FOR UPDATE SKIP LOCKED
         ), kept AS (
             INSERT INTO audit_logs_archive (%1$s)
             SELECT %1$s FROM audit_logs WHERE id IN (SELECT id FROM old)
             RETURNING id
         )
         DELETE FROM audit_logs WHERE id IN (SELECT id FROM kept)', cols)
      USING older_than_days, batch_size;
    GET DIAGNOSTICS moved = ROW_COUNT;
    RETURN moved;
END
$$;

-- Deletes up to batch_size rows, live and archived, past their workspace's
-- period, or past default_days where it chose none. No caller gets below a year.
CREATE OR REPLACE FUNCTION public.purge_audit_logs(default_days integer, batch_size integer DEFAULT 1000)
    RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'pg_temp'
AS $$
DECLARE
    floor_days constant integer := 365;
    source regclass;
    chosen record;
    removed integer := 0;
    n integer;
BEGIN
    IF default_days IS NULL OR batch_size IS NULL OR batch_size < 1 THEN
        RAISE EXCEPTION 'purge_audit_logs needs a period in days and a batch size above zero';
    END IF;
    FOREACH source IN ARRAY ARRAY['audit_logs_archive'::regclass, 'audit_logs'::regclass] LOOP
        FOR chosen IN SELECT id, audit_retention_days AS days FROM tenants WHERE audit_retention_days IS NOT NULL LOOP
            EXIT WHEN removed >= batch_size;
            EXECUTE format(
                'DELETE FROM %1$s WHERE id IN (
                     SELECT id FROM %1$s WHERE tenant_id = $1 AND created_at < now() - make_interval(days => $2) LIMIT $3)', source)
              USING chosen.id, greatest(chosen.days, floor_days), batch_size - removed;
            GET DIAGNOSTICS n = ROW_COUNT;
            removed := removed + n;
        END LOOP;
        EXIT WHEN removed >= batch_size;
        EXECUTE format(
            'DELETE FROM %1$s WHERE id IN (
                 SELECT a.id FROM %1$s a
                  WHERE a.created_at < now() - make_interval(days => $1)
                    AND NOT EXISTS (SELECT 1 FROM tenants t WHERE t.id = a.tenant_id AND t.audit_retention_days IS NOT NULL)
                  LIMIT $2)', source)
          USING greatest(default_days, floor_days), batch_size - removed;
        GET DIAGNOSTICS n = ROW_COUNT;
        removed := removed + n;
    END LOOP;
    RETURN removed;
END
$$;

CREATE OR REPLACE FUNCTION public.cleanup_old_audit_logs(retention_days integer DEFAULT 2557)
    RETURNS integer
    LANGUAGE plpgsql
AS $$
DECLARE
    deleted_count integer := 0;
    n integer;
BEGIN
    LOOP
        n := public.purge_audit_logs(retention_days, 10000);
        deleted_count := deleted_count + n;
        EXIT WHEN n < 10000;
    END LOOP;
    RAISE NOTICE 'Deleted % audit log rows past their workspace''s period (% days where it chose none)', deleted_count, retention_days;
    RETURN deleted_count;
END
$$;

-- The runtime roles get EXECUTE from the server's boot grants.
REVOKE EXECUTE ON FUNCTION public.archive_audit_logs(integer, integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.purge_audit_logs(integer, integer) FROM PUBLIC;

-- Without deleted_at: the soft-delete clean-up of the release before this one
-- takes every relation with that column for a table, and its nightly run would
-- fail on the view.
--
-- Run as a statement of its own because sqlc, which reads these files, does not
-- follow the search_path and stops at a view over an unqualified table.
DO $$
BEGIN
    EXECUTE $view$
CREATE OR REPLACE VIEW public.audit_log_history WITH (security_invoker = true) AS
SELECT id, company_id, tenant_id, actor_id, action, entity_name, entity_id, metadata, created_at, updated_at,
       created_by_id, created_by, is_sample, severity, error_message, user_email, role_type, resource,
       user_name, changes, session_id, ip_address, entity_type, user_id, role_id, resource_action, request_id,
       user_agent, status, permission_changes, version, impersonator_id, impersonator_role, archived, archived_at,
       archived_by_id, archive_reason, plugin_id, seq_id, source_domain, actor_profile_id, actor_email, actor_role,
       record_id, summary, before_json, after_json
  FROM audit_logs WHERE deleted_at IS NULL
UNION ALL
SELECT id, company_id, tenant_id, actor_id, action, entity_name, entity_id, metadata, created_at, updated_at,
       created_by_id, created_by, is_sample, severity, error_message, user_email, role_type, resource,
       user_name, changes, session_id, ip_address, entity_type, user_id, role_id, resource_action, request_id,
       user_agent, status, permission_changes, version, impersonator_id, impersonator_role, archived, archived_at,
       archived_by_id, archive_reason, plugin_id, seq_id, source_domain, actor_profile_id, actor_email, actor_role,
       record_id, summary, before_json, after_json
  FROM audit_logs_archive WHERE deleted_at IS NULL
$view$;
END
$$;
