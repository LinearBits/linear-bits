-- Migration: 20261223050100_erp_cost_center_dimension.sql
--
-- Posted ledger lines can name a cost center: a branch, a department or a
-- project (cost_centers.kind). The company profit and loss can then be split
-- by it. A line without one is unassigned; every line posted before this
-- migration is, and stays so.
--
-- invoices, expenses and fixed_assets carry the cost center a person chose;
-- finance puts it on the lines it posts for them. cost_center_defaults says
-- which cost center a warehouse's or a till's own postings go to. A department
-- already names its cost center (departments.cost_center, by code or name), so
-- it has no row there.
--
-- guard_sealed_journal_lines also refuses to change the cost center of a posted
-- line: a correction is a new journal that moves the amount.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the finance schema.
-- Changes to existing tables run inside a DO block because sqlc cannot resolve
-- an unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE cost_centers ADD COLUMN IF NOT EXISTS kind text DEFAULT 'department' NOT NULL;
    ALTER TABLE cost_centers DROP CONSTRAINT IF EXISTS cost_centers_kind_check;
    ALTER TABLE cost_centers ADD CONSTRAINT cost_centers_kind_check CHECK (kind IN ('branch', 'department', 'project'));

    ALTER TABLE transaction_ledgers ADD COLUMN IF NOT EXISTS cost_center_id text;
    ALTER TABLE transaction_ledgers DROP CONSTRAINT IF EXISTS transaction_ledgers_cost_center_fkey;
    ALTER TABLE transaction_ledgers ADD CONSTRAINT transaction_ledgers_cost_center_fkey
        FOREIGN KEY (tenant_id, company_id, cost_center_id) REFERENCES cost_centers (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS transaction_ledgers_cost_center_id_idx
        ON transaction_ledgers (tenant_id, company_id, cost_center_id) WHERE cost_center_id IS NOT NULL;

    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cost_center_id text;
    ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_cost_center_fkey;
    ALTER TABLE invoices ADD CONSTRAINT invoices_cost_center_fkey
        FOREIGN KEY (tenant_id, company_id, cost_center_id) REFERENCES cost_centers (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS invoices_cost_center_id_idx
        ON invoices (tenant_id, company_id, cost_center_id) WHERE cost_center_id IS NOT NULL;

    ALTER TABLE expenses ADD COLUMN IF NOT EXISTS cost_center_id text;
    ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_cost_center_fkey;
    ALTER TABLE expenses ADD CONSTRAINT expenses_cost_center_fkey
        FOREIGN KEY (tenant_id, company_id, cost_center_id) REFERENCES cost_centers (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS expenses_cost_center_id_idx
        ON expenses (tenant_id, company_id, cost_center_id) WHERE cost_center_id IS NOT NULL;

    ALTER TABLE fixed_assets ADD COLUMN IF NOT EXISTS cost_center_id text;
    ALTER TABLE fixed_assets DROP CONSTRAINT IF EXISTS fixed_assets_cost_center_fkey;
    ALTER TABLE fixed_assets ADD CONSTRAINT fixed_assets_cost_center_fkey
        FOREIGN KEY (tenant_id, company_id, cost_center_id) REFERENCES cost_centers (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS fixed_assets_cost_center_id_idx
        ON fixed_assets (tenant_id, company_id, cost_center_id) WHERE cost_center_id IS NOT NULL;
END
$erp$;

CREATE TABLE IF NOT EXISTS cost_center_defaults (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    source_type text NOT NULL,
    source_id text NOT NULL,
    cost_center_id text NOT NULL,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT cost_center_defaults_source_type_check CHECK (source_type IN ('warehouse', 'register')),
    CONSTRAINT cost_center_defaults_source_key UNIQUE (tenant_id, company_id, source_type, source_id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT cost_center_defaults_cost_center_fkey FOREIGN KEY (tenant_id, company_id, cost_center_id)
        REFERENCES cost_centers (tenant_id, company_id, id)
);
CREATE INDEX IF NOT EXISTS cost_center_defaults_cost_center_id_idx
    ON cost_center_defaults (tenant_id, company_id, cost_center_id);

ALTER TABLE cost_center_defaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE cost_center_defaults FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'cost_center_defaults' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON cost_center_defaults
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

CREATE OR REPLACE FUNCTION public.guard_sealed_journal_lines()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    st text;
BEGIN
    SELECT lower(status) INTO st FROM journals WHERE id = OLD.journal_id;
    IF st IN ('posted', 'reversed', 'voided') THEN
        IF TG_OP = 'DELETE' THEN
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
$function$;
