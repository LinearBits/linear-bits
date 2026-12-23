-- Migration: 20261223070100_erp_workspace_lifecycle.sql
--
-- A deleted workspace was only hidden: nobody could bring it back, and nothing
-- ever removed its data. An owner could not take a full copy either. This
-- migration adds:
--
-- 1. workspace_exports: one row per full copy an owner asked for. A job builds
--    the ZIP; expires_at is when the file is removed again.
-- 2. workspace_deletions: one row per deletion, from the day it is asked for
--    to the day the workspace is restored or its data erased. erase_after ends
--    the time in which the owner can still restore it. planned and removed hold
--    the row count of each table before and after the erasure, so what was
--    removed can still be shown when the data is gone. The check on erase_after
--    is a floor no setting can lower.
-- 3. erase_workspace_rows, the only way the server erases a workspace. It works
--    on one workspace, one that is deleted, past erase_after, not on hold and
--    marked as being erased, and refuses anything else. It runs as the owner of
--    the tables because the audit log cannot be deleted by the server's roles
--    (20261222210300_erp_audit_append_only_archive).
-- 4. The guards on posted journal lines and approved budgets let a workspace
--    that is being erased go. They hold for every other delete.
--
-- Workspaces deleted before this migration get the full 30 days from today:
-- their owners were never told of a date.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS workspace_exports (
    id              text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    requested_by_id text NOT NULL,
    status          text NOT NULL DEFAULT 'queued',
    attempts        integer NOT NULL DEFAULT 0,
    file_key        text,
    size_bytes      bigint,
    record_count    bigint,
    file_count      integer,
    files_missing   integer NOT NULL DEFAULT 0,
    error           text,
    started_at      timestamptz,
    finished_at     timestamptz,
    expires_at      timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT workspace_exports_status_check CHECK (status IN ('queued', 'running', 'ready', 'failed', 'expired')),
    CONSTRAINT workspace_exports_ready_check CHECK (status <> 'ready' OR (file_key IS NOT NULL AND expires_at IS NOT NULL)),
    CONSTRAINT workspace_exports_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants (id)
);

CREATE INDEX IF NOT EXISTS workspace_exports_tenant_created_idx ON workspace_exports (tenant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS workspace_exports_one_open_uidx ON workspace_exports (tenant_id) WHERE status IN ('queued', 'running');
CREATE INDEX IF NOT EXISTS workspace_exports_due_idx ON workspace_exports (created_at) WHERE status IN ('queued', 'running');
CREATE INDEX IF NOT EXISTS workspace_exports_expiry_idx ON workspace_exports (expires_at) WHERE status = 'ready';

CREATE TABLE IF NOT EXISTS workspace_deletions (
    id              text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    status          text NOT NULL DEFAULT 'deleted',
    deleted_at      timestamptz NOT NULL,
    deleted_by_id   text,
    erase_after     timestamptz NOT NULL,
    was_active      boolean NOT NULL DEFAULT true,
    on_hold         boolean NOT NULL DEFAULT false,
    hold_reason     text,
    held_by_id      text,
    restored_at     timestamptz,
    restored_by_id  text,
    planned         jsonb,
    removed         jsonb NOT NULL DEFAULT '{}'::jsonb,
    files_planned   integer,
    files_removed   integer NOT NULL DEFAULT 0,
    erase_started_at timestamptz,
    erased_at       timestamptz,
    error           text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT workspace_deletions_status_check CHECK (status IN ('deleted', 'restored', 'erasing', 'erased')),
    CONSTRAINT workspace_deletions_grace_check CHECK (erase_after >= deleted_at + interval '168 hours'),
    CONSTRAINT workspace_deletions_restored_check CHECK ((status = 'restored') = (restored_at IS NOT NULL)),
    CONSTRAINT workspace_deletions_planned_check CHECK (status NOT IN ('erasing', 'erased') OR (planned IS NOT NULL AND erase_started_at IS NOT NULL)),
    CONSTRAINT workspace_deletions_erased_check CHECK ((status = 'erased') = (erased_at IS NOT NULL)),
    CONSTRAINT workspace_deletions_hold_check CHECK (NOT on_hold OR hold_reason IS NOT NULL),
    CONSTRAINT workspace_deletions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants (id)
);

CREATE INDEX IF NOT EXISTS workspace_deletions_tenant_created_idx ON workspace_deletions (tenant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS workspace_deletions_one_open_uidx ON workspace_deletions (tenant_id) WHERE status IN ('deleted', 'erasing');
CREATE INDEX IF NOT EXISTS workspace_deletions_due_idx ON workspace_deletions (erase_after) WHERE status IN ('deleted', 'erasing');

ALTER TABLE workspace_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_exports FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON workspace_exports;
CREATE POLICY tenant_isolation ON workspace_exports
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE workspace_deletions ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_deletions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON workspace_deletions;
CREATE POLICY tenant_isolation ON workspace_deletions
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

INSERT INTO workspace_deletions (tenant_id, deleted_at, erase_after)
SELECT t.id, t.deleted_at, greatest(t.deleted_at, now()) + interval '30 days'
  FROM tenants t
 WHERE t.deleted_at IS NOT NULL
   AND t.tenant_type = 'organization'
   AND NOT COALESCE(t.is_system, false)
   AND NOT EXISTS (SELECT 1 FROM workspace_deletions d WHERE d.tenant_id = t.id);

-- Whether this workspace's data is being removed for good. The guards below ask
-- it from any role, so it reads past row-level security and answers only that.
CREATE OR REPLACE FUNCTION public.workspace_is_being_erased(workspace uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'pg_temp'
AS $$
    SELECT EXISTS (
        SELECT 1
          FROM workspace_deletions d
          JOIN tenants t ON t.id = d.tenant_id
         WHERE d.tenant_id = workspace
           AND d.status = 'erasing'
           AND NOT d.on_hold
           AND d.erase_after <= now()
           AND t.deleted_at IS NOT NULL
           AND t.tenant_type = 'organization'
           AND NOT COALESCE(t.is_system, false))
$$;

-- Deletes the rows of one workspace from the named tables and returns how many
-- went from each. One table goes in batches of batch_size rows; tables that
-- point at each other are named together and go in one statement, because their
-- keys are only checked at its end.
CREATE OR REPLACE FUNCTION public.erase_workspace_rows(workspace uuid, table_names text[], batch_size integer)
    RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'pg_temp'
AS $$
DECLARE
    target_name text;
    target regclass;
    deletes text[] := '{}';
    counts text[] := '{}';
    result jsonb;
BEGIN
    IF workspace IS NULL OR COALESCE(cardinality(table_names), 0) = 0 OR batch_size IS NULL OR batch_size < 1 THEN
        RAISE EXCEPTION 'erase_workspace_rows needs a workspace, tables and a batch size above zero';
    END IF;
    -- A restore or a hold that comes in now waits for this batch, and the next
    -- batch sees it.
    PERFORM 1 FROM workspace_deletions WHERE tenant_id = workspace AND status = 'erasing' FOR SHARE;
    IF NOT public.workspace_is_being_erased(workspace) THEN
        RAISE EXCEPTION 'workspace % is not due to be erased', workspace USING ERRCODE = 'insufficient_privilege';
    END IF;
    FOREACH target_name IN ARRAY table_names LOOP
        SELECT c.oid::regclass INTO target
          FROM pg_class c
          JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
         WHERE c.oid = to_regclass(quote_ident(target_name)) AND c.relkind IN ('r', 'p') AND a.atttypid = 'uuid'::regtype;
        -- interview_sessions is the host's table: it keeps a tenant_id and lives in
        -- public, where the ERP's tables may live too.
        IF target IS NULL OR target_name IN ('tenants', 'workspace_deletions', 'interview_sessions') THEN
            RAISE EXCEPTION '% does not hold the rows of a workspace', target_name;
        END IF;
        IF cardinality(table_names) = 1 AND NOT EXISTS (
               SELECT 1 FROM pg_constraint WHERE contype = 'f' AND conrelid = target AND confrelid = target) THEN
            deletes := deletes || format(
                'd%s AS (DELETE FROM %s WHERE ctid = ANY (ARRAY(SELECT ctid FROM %s WHERE tenant_id = $1 LIMIT $2)) AND tenant_id = $1 RETURNING 1)',
                cardinality(deletes) + 1, target, target);
        ELSE
            deletes := deletes || format('d%s AS (DELETE FROM %s WHERE tenant_id = $1 AND $2 > 0 RETURNING 1)',
                cardinality(deletes) + 1, target);
        END IF;
        counts := counts || format('%L, (SELECT count(*) FROM d%s)', target_name, cardinality(deletes));
    END LOOP;
    EXECUTE format('WITH %s SELECT jsonb_build_object(%s)', array_to_string(deletes, ', '), array_to_string(counts, ', '))
       INTO result USING workspace, batch_size;
    RETURN result;
END
$$;

-- The runtime roles get EXECUTE from the server's boot grants.
REVOKE EXECUTE ON FUNCTION public.erase_workspace_rows(uuid, text[], integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.guard_sealed_journal_lines() RETURNS trigger
    LANGUAGE plpgsql
AS $$
DECLARE
    st text;
BEGIN
    SELECT lower(status) INTO st FROM journals WHERE id = OLD.journal_id;
    IF st IN ('posted', 'reversed', 'voided') THEN
        IF TG_OP = 'DELETE' THEN
            IF public.workspace_is_being_erased(OLD.tenant_id) THEN
                RETURN OLD;
            END IF;
            RAISE EXCEPTION 'lines of a % journal cannot be deleted', st USING ERRCODE = '23514';
        END IF;
        IF (NEW.journal_id, NEW.account_id, NEW.debit, NEW.credit, NEW.transaction_date, NEW.tenant_id, NEW.company_id, NEW.cost_center_id)
            IS DISTINCT FROM (OLD.journal_id, OLD.account_id, OLD.debit, OLD.credit, OLD.transaction_date, OLD.tenant_id, OLD.company_id, OLD.cost_center_id) THEN
            RAISE EXCEPTION 'lines of a % journal cannot be changed', st USING ERRCODE = '23514';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.budget_lines_guard() RETURNS trigger
    LANGUAGE plpgsql
AS $$
DECLARE
  b_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF (OLD.status <> 'draft' OR EXISTS (SELECT 1 FROM budgets b WHERE b.id = OLD.budget_id AND b.status = 'pending'))
       AND public.workspace_is_being_erased(OLD.tenant_id) THEN
      RETURN OLD;
    END IF;
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'only a draft budget line can be deleted' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM budgets b WHERE b.id = OLD.budget_id AND b.status = 'pending') THEN
      RAISE EXCEPTION 'budget % is waiting for approval', OLD.budget_id USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  SELECT b.status INTO b_status
  FROM budgets b
  WHERE b.id = NEW.budget_id AND b.tenant_id = NEW.tenant_id AND b.company_id = NEW.company_id
    AND b.deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'budget % not found in this company', NEW.budget_id USING ERRCODE = 'check_violation';
  END IF;
  IF b_status = 'closed' THEN
    RAISE EXCEPTION 'budget % is closed', NEW.budget_id USING ERRCODE = 'check_violation';
  END IF;
  IF b_status = 'pending' THEN
    RAISE EXCEPTION 'budget % is waiting for approval', NEW.budget_id USING ERRCODE = 'check_violation';
  END IF;
  IF (TG_OP = 'INSERT' OR NEW.account_id IS DISTINCT FROM OLD.account_id) AND NOT EXISTS (
       SELECT 1 FROM chart_of_accounts a
       WHERE a.id = NEW.account_id AND a.tenant_id = NEW.tenant_id AND a.company_id = NEW.company_id
         AND a.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'account % not found in this company', NEW.account_id USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.status <> OLD.status AND NOT (
       (OLD.status = 'draft' AND NEW.status = 'approved')
    OR (OLD.status = 'approved' AND NEW.status IN ('locked', 'draft'))) THEN
    RAISE EXCEPTION 'a budget line cannot move from % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.budgets_guard() RETURNS trigger
    LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' AND NOT public.workspace_is_being_erased(OLD.tenant_id) THEN
      RAISE EXCEPTION 'only a draft budget can be deleted' USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status <> OLD.status AND NOT (
         (OLD.status = 'draft' AND NEW.status IN ('approved', 'pending'))
      OR (OLD.status = 'pending' AND NEW.status IN ('approved', 'draft'))
      OR (OLD.status = 'approved' AND NEW.status = 'closed')) THEN
      RAISE EXCEPTION 'a budget cannot move from % to %', OLD.status, NEW.status USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.status <> 'draft' AND NEW.fiscal_year IS DISTINCT FROM OLD.fiscal_year THEN
      RAISE EXCEPTION 'the fiscal year of an approved budget cannot change' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.status <> 'draft' AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'only a draft budget can be deleted' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'approved' AND COALESCE(NEW.archived, false) AND NOT COALESCE(OLD.archived, false) THEN
      RAISE EXCEPTION 'an approved budget cannot be archived; close it first' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  NEW.total_amount := public.budget_lines_total(NEW.id);
  RETURN NEW;
END
$$;
