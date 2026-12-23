-- Migration: 20261222170300_erp_stock_value_days.sql
--
-- What a company's stock was worth at the end of each day. A daily job writes
-- one stock_value_days row per company and day (the day in the company's own
-- time zone), and a stock_value_positions row for each product, variant and
-- warehouse whose quantity, cost or inventory account changed since its last
-- one. The position at the end of a day is therefore the latest row of each
-- item up to that day. Landed cost and average cost changes are not stock
-- movements, so a past value cannot be worked out exactly any other way.
--
-- Positions keep no foreign key to the product, variant or warehouse: they are
-- history, and must not stop one of those from being deleted.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new ones to the supply schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS stock_value_days (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    snapshot_date date NOT NULL,
    -- A movement of the day entered after this is not in the positions.
    taken_at timestamptz DEFAULT now() NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT stock_value_days_company_day_key UNIQUE (tenant_id, company_id, snapshot_date),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS stock_value_positions (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    snapshot_date date NOT NULL,
    product_id text NOT NULL,
    product_variant_id text,
    warehouse_id text NOT NULL,
    quantity numeric(19,4) NOT NULL,
    unit_cost numeric(19,4) NOT NULL,
    inventory_account text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT stock_value_positions_item_day_key
        UNIQUE NULLS NOT DISTINCT (tenant_id, company_id, product_id, product_variant_id, warehouse_id, snapshot_date),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

ALTER TABLE stock_value_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_value_days FORCE ROW LEVEL SECURITY;
ALTER TABLE stock_value_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_value_positions FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'stock_value_days' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON stock_value_days
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'stock_value_positions' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON stock_value_positions
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
