-- Migration: 20261222170100_erp_batch_stock.sql
--
-- Where the units of a batch are. batches.quantity stays the batch's total:
-- what is in the warehouses plus what is on its way between them. batch_stock
-- splits what is in the warehouses by warehouse and variant, and
-- stock_movement_batches records how much of each batch every stock movement
-- carried, so a batch can be followed from the supplier to the customer. A
-- movement that carried one batch also names it in stock_movements.batch_id.
--
-- A batch_stock row without a warehouse holds units whose place was never
-- recorded: before this migration a batch had one quantity for the whole
-- company. Existing quantities go to the one warehouse (and the one variant)
-- that has stock of the product; when there are several, the place is left
-- empty and the units are used up wherever the batch is sold next. Units on a
-- transfer that is still in transit are in no warehouse and are left out.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new ones to the supply
-- schema. Changes to existing tables run inside a DO block because sqlc
-- cannot resolve an unqualified suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS batch_stock (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    batch_id text NOT NULL,
    product_variant_id text,
    warehouse_id text,
    quantity numeric(19,4) DEFAULT 0 NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT batch_stock_quantity_check CHECK (quantity >= 0),
    CONSTRAINT batch_stock_place_key UNIQUE NULLS NOT DISTINCT (batch_id, warehouse_id, product_variant_id),
    CONSTRAINT batch_stock_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES batches (id) ON DELETE CASCADE,
    CONSTRAINT batch_stock_product_variant_id_fkey FOREIGN KEY (product_variant_id) REFERENCES product_variants (id),
    CONSTRAINT batch_stock_warehouse_id_fkey FOREIGN KEY (warehouse_id) REFERENCES warehouses (id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS batch_stock_tenant_id_company_id_idx ON batch_stock (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS batch_stock_warehouse_id_idx ON batch_stock (warehouse_id);
CREATE INDEX IF NOT EXISTS batch_stock_product_variant_id_idx
    ON batch_stock (product_variant_id) WHERE product_variant_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS stock_movement_batches (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    stock_movement_id text NOT NULL,
    batch_id text NOT NULL,
    quantity numeric(19,4) NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT stock_movement_batches_quantity_check CHECK (quantity <> 0),
    CONSTRAINT stock_movement_batches_movement_batch_key UNIQUE (stock_movement_id, batch_id),
    CONSTRAINT stock_movement_batches_stock_movement_id_fkey FOREIGN KEY (stock_movement_id) REFERENCES stock_movements (id) ON DELETE CASCADE,
    CONSTRAINT stock_movement_batches_batch_id_fkey FOREIGN KEY (batch_id) REFERENCES batches (id) ON DELETE CASCADE,
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS stock_movement_batches_batch_id_idx ON stock_movement_batches (batch_id);
CREATE INDEX IF NOT EXISTS stock_movement_batches_tenant_id_company_id_idx ON stock_movement_batches (tenant_id, company_id);

ALTER TABLE batch_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE batch_stock FORCE ROW LEVEL SECURITY;
ALTER TABLE stock_movement_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movement_batches FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'batch_stock' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON batch_stock
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'stock_movement_batches' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON stock_movement_batches
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

DO $erp$
BEGIN
    CREATE INDEX IF NOT EXISTS stock_movements_batch_id_idx ON stock_movements (batch_id) WHERE batch_id IS NOT NULL;

    -- Migrations run as an owner that bypasses row-level security.
    INSERT INTO batch_stock (tenant_id, company_id, batch_id, product_variant_id, warehouse_id, quantity)
    SELECT placed.tenant_id, placed.company_id, placed.id, placed.variant_id, placed.warehouse_id, placed.quantity
    FROM (
        SELECT b.tenant_id, b.company_id, b.id,
               CASE WHEN COUNT(DISTINCT COALESCE(sl.product_variant_id, '')) = 1 THEN MAX(sl.product_variant_id) END AS variant_id,
               CASE WHEN COUNT(DISTINCT sl.warehouse_id) = 1 THEN MAX(sl.warehouse_id) END AS warehouse_id,
               b.quantity - COALESCE((
                   SELECT SUM(i.quantity)
                   FROM stock_transfer_items i
                   JOIN stock_transfers t ON t.id = i.stock_transfer_id
                   WHERE i.batch_id = b.id AND i.deleted_at IS NULL AND t.deleted_at IS NULL
                     AND LOWER(COALESCE(t.status, '')) = 'in_transit'
               ), 0) AS quantity
        FROM batches b
        LEFT JOIN stock_levels sl
          ON sl.tenant_id = b.tenant_id AND sl.company_id = b.company_id AND sl.product_id = b.product_id
         AND sl.deleted_at IS NULL AND sl.quantity_on_hand > 0
        WHERE b.deleted_at IS NULL AND b.quantity > 0
          AND NOT EXISTS (SELECT 1 FROM batch_stock s WHERE s.batch_id = b.id)
        GROUP BY b.id
    ) placed
    WHERE placed.quantity > 0;
END
$erp$;
