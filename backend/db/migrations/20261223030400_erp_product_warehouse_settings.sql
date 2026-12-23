-- Migration: 20261223030400_erp_product_warehouse_settings.sql
--
-- What one warehouse wants of one item: the level at which it should be
-- reordered there, how much it holds at most, and the bin it lies in. The
-- product keeps its own company-wide level; a warehouse without a row here
-- goes by that one, so nothing changes until a row is written.
--
-- A row without a variant counts for every variant of the product that has no
-- row of its own in that warehouse.

CREATE TABLE IF NOT EXISTS product_warehouse_settings (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    warehouse_id text NOT NULL,
    product_id text NOT NULL,
    product_variant_id text,
    reorder_level numeric(14,4),
    max_stock_level numeric(14,4),
    bin_location text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    created_by_id text,
    updated_by_id text,
    CONSTRAINT product_warehouse_settings_reorder_level_check CHECK (reorder_level >= 0),
    CONSTRAINT product_warehouse_settings_max_stock_level_check CHECK (max_stock_level >= COALESCE(reorder_level, 0)),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT product_warehouse_settings_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id)
        REFERENCES warehouses (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT product_warehouse_settings_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id)
        REFERENCES products (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT product_warehouse_settings_variant_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id)
        REFERENCES product_variants (tenant_id, company_id, product_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS product_warehouse_settings_item_idx
    ON product_warehouse_settings (tenant_id, company_id, product_id, warehouse_id, COALESCE(product_variant_id, ''));
CREATE INDEX IF NOT EXISTS product_warehouse_settings_variant_idx
    ON product_warehouse_settings (tenant_id, company_id, product_id, product_variant_id);
CREATE INDEX IF NOT EXISTS product_warehouse_settings_warehouse_idx
    ON product_warehouse_settings (tenant_id, company_id, warehouse_id, bin_location);

ALTER TABLE product_warehouse_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_warehouse_settings FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'product_warehouse_settings' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON product_warehouse_settings
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
