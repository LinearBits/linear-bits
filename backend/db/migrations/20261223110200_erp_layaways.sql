-- Migration: 20261223110200_erp_layaways.sql
--
-- Goods set aside at the till until they are paid for. A layaway is a sales
-- order: confirmed, so its stock is held, and paid ahead by deposits, so nothing
-- is sold until its invoice is made when the customer collects. Whether it is
-- open, collected or cancelled is the order's status. This table is what the
-- order does not say: the till it was made at, the last day to pay, and what the
-- company keeps of the money when it is cancelled. That share is the one agreed
-- on the day, whatever the setting says later.
--
-- request_key makes a repeated request answer with the layaway it made.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the commerce schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS layaways (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    sales_order_id text NOT NULL,
    register_id text NOT NULL,
    collect_by date NOT NULL,
    keep_percent numeric(7,4) DEFAULT 0 NOT NULL,
    keep_account_id text,
    request_key text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    created_by text,
    cancel_reason text,
    CONSTRAINT layaways_keep_check CHECK (keep_percent >= 0 AND keep_percent <= 100 AND (keep_percent = 0 OR keep_account_id IS NOT NULL)),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT layaways_sales_order_fkey FOREIGN KEY (tenant_id, company_id, sales_order_id) REFERENCES sales_orders (tenant_id, company_id, id),
    CONSTRAINT layaways_register_fkey FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES registers (tenant_id, company_id, id),
    CONSTRAINT layaways_keep_account_fkey FOREIGN KEY (tenant_id, company_id, keep_account_id) REFERENCES chart_of_accounts (tenant_id, company_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS layaways_sales_order_key ON layaways (tenant_id, company_id, sales_order_id);
CREATE UNIQUE INDEX IF NOT EXISTS layaways_request_key ON layaways (tenant_id, company_id, request_key);
CREATE INDEX IF NOT EXISTS layaways_collect_by_idx ON layaways (tenant_id, company_id, collect_by);
CREATE INDEX IF NOT EXISTS layaways_register_idx ON layaways (tenant_id, company_id, register_id);
CREATE INDEX IF NOT EXISTS layaways_keep_account_idx ON layaways (tenant_id, company_id, keep_account_id) WHERE keep_account_id IS NOT NULL;

ALTER TABLE layaways ENABLE ROW LEVEL SECURITY;
ALTER TABLE layaways FORCE ROW LEVEL SECURITY;

DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'layaways' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON layaways
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
