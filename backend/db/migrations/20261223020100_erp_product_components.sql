-- Migration: 20261223020100_erp_product_components.sql
--
-- What a product is made of. One row says how much of a stocked item one unit
-- of the product takes, in the item's own stock unit. A bundle (a gift box, a
-- combo, a recipe) keeps no stock: its components leave stock when it is
-- sold. A stocked product with components is one the shop makes ahead.
--
-- A row with a product_variant_id belongs to that size or colour alone; a
-- variant with rows of its own does not use the product's. Rows are written
-- only by the catalog's setProductComponents, which replaces a whole list.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the commerce
-- schema (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS product_components (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    product_id text NOT NULL,
    product_variant_id text,
    component_product_id text NOT NULL,
    component_variant_id text,
    quantity numeric(19,4) NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT product_components_quantity_check CHECK (quantity > 0),
    CONSTRAINT product_components_not_itself_check CHECK (component_product_id <> product_id),
    CONSTRAINT product_components_part_key UNIQUE NULLS NOT DISTINCT
        (product_id, product_variant_id, component_product_id, component_variant_id),
    CONSTRAINT product_components_product_id_fkey FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT product_components_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES product_variants (id) ON DELETE CASCADE,
    CONSTRAINT product_components_component_product_id_fkey FOREIGN KEY (component_product_id) REFERENCES products (id) ON DELETE CASCADE,
    CONSTRAINT product_components_component_variant_id_fkey FOREIGN KEY (component_variant_id) REFERENCES product_variants (id) ON DELETE CASCADE,
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS product_components_tenant_id_company_id_idx ON product_components (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS product_components_component_product_id_idx ON product_components (component_product_id);
CREATE INDEX IF NOT EXISTS product_components_product_variant_id_idx
    ON product_components (product_variant_id) WHERE product_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS product_components_component_variant_id_idx
    ON product_components (component_variant_id) WHERE component_variant_id IS NOT NULL;

ALTER TABLE product_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_components FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'product_components' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON product_components
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
