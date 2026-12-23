-- Migration: 20261223010200_erp_sales_deliveries.sql
--
-- A delivery sends part or all of a sales order to the customer, before or
-- apart from its invoice. It is a pick list while it is a draft; dispatching
-- it takes its goods out of stock and prints as a delivery note. What each
-- order line has had delivered is kept on the line (delivered_quantity in
-- sales_orders.items), beside what it has had invoiced.
--
-- sales_orders.has_backorder marks a confirmed order that is waiting for
-- stock, so goods that arrive are set aside for the oldest such order first.
--
-- delivered_goods_costs moves what delivered goods cost from "Goods delivered
-- not invoiced" to cost of goods sold: one row per product when an invoice
-- bills them, and its reverse when that invoice is voided.
--
-- A serial number that left on a delivery names it, as one sold on an invoice
-- names the invoice.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves them to their suite's schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS has_backorder boolean DEFAULT false NOT NULL;
    CREATE INDEX IF NOT EXISTS sales_orders_backorder_idx
        ON sales_orders (tenant_id, company_id, order_date, id) WHERE has_backorder;

    ALTER TABLE serial_numbers ADD COLUMN IF NOT EXISTS delivery_id text;
    CREATE INDEX IF NOT EXISTS serial_numbers_delivery_id_idx
        ON serial_numbers (delivery_id) WHERE delivery_id IS NOT NULL;
END
$erp$;

CREATE TABLE IF NOT EXISTS sales_deliveries (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    delivery_number text NOT NULL,
    status text DEFAULT 'draft' NOT NULL,
    sales_order_id text NOT NULL,
    order_number text DEFAULT '' NOT NULL,
    customer_id text,
    customer_name text DEFAULT '' NOT NULL,
    warehouse_id text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    ship_to text DEFAULT '' NOT NULL,
    carrier text DEFAULT '' NOT NULL,
    tracking_number text DEFAULT '' NOT NULL,
    notes text DEFAULT '' NOT NULL,
    dispatched_at timestamptz,
    dispatched_by_id text,
    delivered_at timestamptz,
    received_by text DEFAULT '' NOT NULL,
    cancelled_at timestamptz,
    cancelled_by_id text,
    cancel_reason text DEFAULT '' NOT NULL,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT sales_deliveries_status_check CHECK (status IN ('draft', 'dispatched', 'delivered', 'cancelled')),
    CONSTRAINT sales_deliveries_items_check CHECK (jsonb_typeof(items) = 'array'),
    CONSTRAINT sales_deliveries_dispatched_check CHECK (status NOT IN ('dispatched', 'delivered') OR dispatched_at IS NOT NULL),
    CONSTRAINT sales_deliveries_delivered_check CHECK (status <> 'delivered' OR delivered_at IS NOT NULL),
    CONSTRAINT sales_deliveries_cancelled_check CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL)),
    CONSTRAINT sales_deliveries_number_key UNIQUE (tenant_id, company_id, delivery_number),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT sales_deliveries_sales_order_fkey FOREIGN KEY (tenant_id, company_id, sales_order_id)
        REFERENCES sales_orders (tenant_id, company_id, id),
    CONSTRAINT sales_deliveries_warehouse_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id)
        REFERENCES warehouses (tenant_id, company_id, id)
);

CREATE INDEX IF NOT EXISTS sales_deliveries_company_created_idx
    ON sales_deliveries (tenant_id, company_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS sales_deliveries_sales_order_id_idx ON sales_deliveries (sales_order_id);
CREATE INDEX IF NOT EXISTS sales_deliveries_warehouse_id_idx
    ON sales_deliveries (warehouse_id) WHERE warehouse_id IS NOT NULL;

ALTER TABLE sales_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_deliveries FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'sales_deliveries' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON sales_deliveries
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

-- quantity and amount are positive on the invoice's row and negative on its
-- void's. The delivery and the invoice belong to other suites, so neither has
-- a foreign key.
CREATE TABLE IF NOT EXISTS delivered_goods_costs (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    kind text NOT NULL,
    delivery_id text NOT NULL,
    invoice_id text NOT NULL,
    product_id text NOT NULL,
    product_variant_id text DEFAULT '' NOT NULL,
    quantity numeric(19,4) NOT NULL,
    amount numeric(19,4) NOT NULL,
    moved_at timestamptz DEFAULT now() NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT delivered_goods_costs_kind_check CHECK (kind IN ('invoiced', 'voided')),
    CONSTRAINT delivered_goods_costs_sign_check CHECK (
        (kind = 'invoiced' AND quantity > 0 AND amount >= 0) OR (kind = 'voided' AND quantity < 0 AND amount <= 0)),
    CONSTRAINT delivered_goods_costs_once_key
        UNIQUE (tenant_id, company_id, invoice_id, delivery_id, product_id, product_variant_id, kind),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT delivered_goods_costs_product_fkey FOREIGN KEY (tenant_id, company_id, product_id)
        REFERENCES products (tenant_id, company_id, id)
);

CREATE INDEX IF NOT EXISTS delivered_goods_costs_delivery_id_idx
    ON delivered_goods_costs (tenant_id, company_id, delivery_id);
CREATE INDEX IF NOT EXISTS delivered_goods_costs_product_id_idx ON delivered_goods_costs (product_id);
CREATE INDEX IF NOT EXISTS delivered_goods_costs_moved_at_idx
    ON delivered_goods_costs (tenant_id, company_id, moved_at);

ALTER TABLE delivered_goods_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivered_goods_costs FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'delivered_goods_costs' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON delivered_goods_costs
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

-- Goods delivered not invoiced: every company that keeps stock in its books
-- gets the standard account 1230 and its posting. A company whose own chart
-- already uses 1230 picks an account in Settings, Finance, Default accounts.
-- Migrations run as an owner that bypasses row-level security.
DO $erp$
DECLARE
    added RECORD;
BEGIN
    FOR added IN
        INSERT INTO chart_of_accounts (
            id, tenant_id, company_id, account_code, account_name, account_type,
            account_subtype, is_system_account, is_active, description
        )
        SELECT gen_random_uuid()::text, p.tenant_id, p.company_id, '1230',
               CASE WHEN l.account_name LIKE '% - %'
                    THEN 'بضائع مسلّمة لم تصدر فواتيرها - Goods Delivered Not Invoiced'
                    ELSE 'Goods Delivered Not Invoiced' END,
               'asset', 'goods_delivered_not_invoiced', true, true, 'Standard asset account'
        FROM posting_accounts p
        JOIN chart_of_accounts l
          ON l.tenant_id = p.tenant_id AND l.company_id = p.company_id AND l.id = p.account_id
        WHERE p.symbol = 'inventory'
          AND NOT EXISTS (
              SELECT 1 FROM chart_of_accounts c
              WHERE c.tenant_id = p.tenant_id AND c.company_id = p.company_id
                AND c.account_code = '1230' AND c.deleted_at IS NULL)
        RETURNING id, tenant_id, company_id
    LOOP
        INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
        VALUES (added.tenant_id, added.company_id, 'goods_delivered_not_invoiced', added.id)
        ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
    END LOOP;
END
$erp$;
