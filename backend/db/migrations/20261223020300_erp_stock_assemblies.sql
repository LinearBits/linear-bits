-- Migration: 20261223020300_erp_stock_assemblies.sql
--
-- Items a shop made from other stock: quantity units of one product out of its
-- parts (product_components), in one warehouse. unit_cost is what the parts
-- of one unit cost when they were used, and the cost it entered stock at;
-- previous_unit_cost is the product's average cost before it did, which undoing
-- goes back to when nothing else changed it. An assembly that is undone keeps
-- its row and its lines; both stock moves are in stock_movements under
-- reference_type 'stock_assembly' and 'stock_assembly_undo'.
--
-- stock_assembly_lines are the parts as they were used: quantity for the whole
-- assembly, the average cost each left stock at, and the serial numbers and
-- batches ([{"batch_number", "quantity"}]) it took, which undoing puts back.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new ones to the supply schema
-- (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS stock_assemblies (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    assembly_number text NOT NULL,
    product_id text NOT NULL,
    product_variant_id text,
    product_name text DEFAULT '' NOT NULL,
    warehouse_id text NOT NULL,
    quantity numeric(19,4) NOT NULL,
    unit_cost numeric(19,4) DEFAULT 0 NOT NULL,
    total_cost numeric(19,4) DEFAULT 0 NOT NULL,
    previous_unit_cost numeric(19,4),
    status text DEFAULT 'made' NOT NULL,
    serial_numbers jsonb DEFAULT '[]'::jsonb NOT NULL,
    batch_number text,
    expiry_date date,
    notes text,
    made_at timestamptz DEFAULT now() NOT NULL,
    made_by_id text,
    undone_at timestamptz,
    undone_by_id text,
    undo_reason text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT stock_assemblies_quantity_check CHECK (quantity > 0),
    CONSTRAINT stock_assemblies_cost_check CHECK (unit_cost >= 0 AND total_cost >= 0),
    CONSTRAINT stock_assemblies_status_check CHECK (status IN ('made', 'undone')),
    CONSTRAINT stock_assemblies_undone_check CHECK ((status = 'undone') = (undone_at IS NOT NULL)),
    CONSTRAINT stock_assemblies_number_key UNIQUE (tenant_id, company_id, assembly_number),
    CONSTRAINT stock_assemblies_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id),
    CONSTRAINT stock_assemblies_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES product_variants (id),
    CONSTRAINT stock_assemblies_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES warehouses (id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS stock_assemblies_company_made_at_idx ON stock_assemblies (tenant_id, company_id, made_at DESC);
CREATE INDEX IF NOT EXISTS stock_assemblies_product_id_idx ON stock_assemblies (product_id);
CREATE INDEX IF NOT EXISTS stock_assemblies_product_variant_id_idx
    ON stock_assemblies (product_variant_id) WHERE product_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_assemblies_warehouse_id_idx ON stock_assemblies (warehouse_id);

CREATE TABLE IF NOT EXISTS stock_assembly_lines (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    assembly_id text NOT NULL,
    product_id text NOT NULL,
    product_variant_id text,
    product_name text DEFAULT '' NOT NULL,
    quantity numeric(19,4) NOT NULL,
    unit_cost numeric(19,4) DEFAULT 0 NOT NULL,
    serial_numbers jsonb DEFAULT '[]'::jsonb NOT NULL,
    batches jsonb DEFAULT '[]'::jsonb NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT stock_assembly_lines_quantity_check CHECK (quantity > 0),
    CONSTRAINT stock_assembly_lines_cost_check CHECK (unit_cost >= 0),
    CONSTRAINT stock_assembly_lines_assembly_id_fkey FOREIGN KEY (assembly_id) REFERENCES stock_assemblies (id) ON DELETE CASCADE,
    CONSTRAINT stock_assembly_lines_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id),
    CONSTRAINT stock_assembly_lines_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES product_variants (id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS stock_assembly_lines_tenant_id_company_id_idx ON stock_assembly_lines (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS stock_assembly_lines_assembly_id_idx ON stock_assembly_lines (assembly_id);
CREATE INDEX IF NOT EXISTS stock_assembly_lines_product_id_idx ON stock_assembly_lines (product_id);
CREATE INDEX IF NOT EXISTS stock_assembly_lines_product_variant_id_idx
    ON stock_assembly_lines (product_variant_id) WHERE product_variant_id IS NOT NULL;

ALTER TABLE stock_assemblies ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_assemblies FORCE ROW LEVEL SECURITY;
ALTER TABLE stock_assembly_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_assembly_lines FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'stock_assemblies' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON stock_assemblies
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'stock_assembly_lines' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON stock_assembly_lines
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
