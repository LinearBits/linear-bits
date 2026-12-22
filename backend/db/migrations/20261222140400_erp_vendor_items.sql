-- Migration: 20261222140400_erp_vendor_items.sql
--
-- What each supplier charges for an item: a price in one currency, from a
-- quantity, between two dates, with the supplier's own code for the item. A
-- purchase order line without a price takes it from here.
--
-- Prices may overlap. The one for the line's variant, then the highest
-- quantity reached, then the latest start wins, so a new price from a date
-- replaces the old one and a short offer gives way to it again. Two prices
-- that start together would have no winner: the unique index refuses them.

CREATE TABLE IF NOT EXISTS vendor_items (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    vendor_id text NOT NULL,
    product_id text NOT NULL,
    product_variant_id text,
    supplier_sku text,
    unit_price numeric(14,4) NOT NULL,
    currency text NOT NULL,
    min_quantity numeric(14,4) DEFAULT 0 NOT NULL,
    lead_time_days integer,
    valid_from date,
    valid_to date,
    notes text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    created_by_id text,
    updated_by_id text,
    CONSTRAINT vendor_items_unit_price_check CHECK (unit_price >= 0),
    CONSTRAINT vendor_items_min_quantity_check CHECK (min_quantity >= 0),
    CONSTRAINT vendor_items_lead_time_days_check CHECK (lead_time_days >= 0),
    CONSTRAINT vendor_items_period_check CHECK (valid_to >= valid_from),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT vendor_items_vendor_scope_fkey FOREIGN KEY (tenant_id, company_id, vendor_id)
        REFERENCES vendors (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT vendor_items_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id)
        REFERENCES products (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT vendor_items_variant_product_scope_fkey FOREIGN KEY (tenant_id, company_id, product_id, product_variant_id)
        REFERENCES product_variants (tenant_id, company_id, product_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS vendor_items_one_price_per_start_idx
    ON vendor_items (tenant_id, company_id, vendor_id, product_id, COALESCE(product_variant_id, ''),
        currency, min_quantity, COALESCE(valid_from, '-infinity'::date));
CREATE INDEX IF NOT EXISTS vendor_items_product_variant_idx
    ON vendor_items (tenant_id, company_id, product_id, product_variant_id);

ALTER TABLE vendor_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendor_items FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'vendor_items' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON vendor_items
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
