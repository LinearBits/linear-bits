-- Migration: 20261223940100_erp_online_orders.sql
--
-- Orders a restaurant's guests send from its public page, without an account.
--
-- online_order_pages holds one page per company. link_token names the company
-- to a visitor and opens nothing by itself; is_open is off until the company
-- switches it on, so nothing changes for a company that does not. hours are the
-- times guests can order for, as company clock times. category_ids and
-- product_ids are what is on the menu, sold_out_ids what is on it but cannot be
-- ordered on sold_out_day, the company day it was marked. delivery_product_id
-- is the product added to a delivery as its fee, warehouse_id the branch whose
-- tills get the orders (empty: any till).
--
-- online_orders holds one row per order. lines keep what was ordered at the
-- prices the server worked out, and total is what the guest was shown.
-- secret_hash is the SHA-256 of the token in the guest's own link, request_hash
-- that of the browser's request, so a repeated one is the same order. sale_id is
-- the one till sale that took the money: no other sale can. customer_id is the
-- customer that sale was for, when it named one. The guest's name, phone,
-- address and note are emptied 90 days after the order is finished, and an order
-- nobody finished is closed and emptied when nothing happened to it for as long.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS online_order_pages (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    link_token text NOT NULL,
    is_open boolean DEFAULT false NOT NULL,
    takeaway boolean DEFAULT true NOT NULL,
    delivery boolean DEFAULT false NOT NULL,
    hours jsonb DEFAULT '[]'::jsonb NOT NULL,
    prep_minutes integer DEFAULT 30 NOT NULL,
    min_order numeric(18, 4) DEFAULT 0 NOT NULL,
    message text DEFAULT '' NOT NULL,
    category_ids text[] DEFAULT '{}'::text[] NOT NULL,
    product_ids text[] DEFAULT '{}'::text[] NOT NULL,
    sold_out_ids text[] DEFAULT '{}'::text[] NOT NULL,
    sold_out_day date,
    delivery_product_id text,
    warehouse_id text,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT online_order_pages_link_key UNIQUE (link_token),
    CONSTRAINT online_order_pages_company_key UNIQUE (tenant_id, company_id),
    CONSTRAINT online_order_pages_link_check CHECK (length(link_token) >= 12),
    CONSTRAINT online_order_pages_prep_check CHECK (prep_minutes BETWEEN 0 AND 600),
    CONSTRAINT online_order_pages_min_order_check CHECK (min_order >= 0),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT online_order_pages_delivery_product_fkey FOREIGN KEY (tenant_id, company_id, delivery_product_id)
        REFERENCES products (tenant_id, company_id, id) ON DELETE SET NULL (delivery_product_id),
    CONSTRAINT online_order_pages_warehouse_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id)
        REFERENCES warehouses (tenant_id, company_id, id) ON DELETE SET NULL (warehouse_id)
);

CREATE INDEX IF NOT EXISTS online_order_pages_delivery_product_idx
    ON online_order_pages (tenant_id, company_id, delivery_product_id);
CREATE INDEX IF NOT EXISTS online_order_pages_warehouse_idx
    ON online_order_pages (tenant_id, company_id, warehouse_id);

ALTER TABLE online_order_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_order_pages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON online_order_pages;
CREATE POLICY tenant_isolation ON online_order_pages
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

CREATE TABLE IF NOT EXISTS online_orders (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    order_number text NOT NULL,
    secret_hash text NOT NULL,
    request_hash text NOT NULL,
    status text DEFAULT 'new' NOT NULL,
    order_type text NOT NULL,
    guest_name text DEFAULT '' NOT NULL,
    phone text DEFAULT '' NOT NULL,
    address text DEFAULT '' NOT NULL,
    note text DEFAULT '' NOT NULL,
    lines jsonb NOT NULL,
    currency text DEFAULT '' NOT NULL,
    prices_include_tax boolean DEFAULT false NOT NULL,
    subtotal numeric(18, 4) DEFAULT 0 NOT NULL,
    service_charge numeric(18, 4) DEFAULT 0 NOT NULL,
    tax numeric(18, 4) DEFAULT 0 NOT NULL,
    total numeric(18, 4) DEFAULT 0 NOT NULL,
    wanted_at timestamptz,
    ready_at timestamptz,
    reason text DEFAULT '' NOT NULL,
    warehouse_id text,
    register_id text,
    kitchen_ticket_id text,
    sale_id text,
    customer_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    accepted_at timestamptz,
    accepted_by_id text,
    finished_at timestamptz,
    finished_by_id text,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT online_orders_secret_key UNIQUE (secret_hash),
    CONSTRAINT online_orders_request_key UNIQUE (tenant_id, company_id, request_hash),
    CONSTRAINT online_orders_number_key UNIQUE (tenant_id, company_id, order_number),
    CONSTRAINT online_orders_hash_check CHECK (length(secret_hash) = 64 AND length(request_hash) = 64),
    CONSTRAINT online_orders_status_check CHECK (status IN ('new', 'accepted', 'ready', 'completed', 'declined', 'cancelled')),
    CONSTRAINT online_orders_lines_check CHECK (jsonb_typeof(lines) = 'array'),
    CONSTRAINT online_orders_type_check CHECK (order_type IN ('takeaway', 'delivery')),
    CONSTRAINT online_orders_paid_check CHECK ((status = 'completed') = (sale_id IS NOT NULL)),
    CONSTRAINT online_orders_finished_check CHECK ((status IN ('completed', 'declined', 'cancelled')) = (finished_at IS NOT NULL)),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT online_orders_warehouse_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id)
        REFERENCES warehouses (tenant_id, company_id, id) ON DELETE SET NULL (warehouse_id),
    CONSTRAINT online_orders_register_fkey FOREIGN KEY (tenant_id, company_id, register_id)
        REFERENCES registers (tenant_id, company_id, id) ON DELETE SET NULL (register_id),
    CONSTRAINT online_orders_kitchen_ticket_fkey FOREIGN KEY (tenant_id, company_id, kitchen_ticket_id)
        REFERENCES pos_kitchen_tickets (tenant_id, company_id, id) ON DELETE SET NULL (kitchen_ticket_id),
    CONSTRAINT online_orders_sale_fkey FOREIGN KEY (tenant_id, company_id, sale_id)
        REFERENCES sales (tenant_id, company_id, id),
    CONSTRAINT online_orders_customer_fkey FOREIGN KEY (tenant_id, company_id, customer_id)
        REFERENCES customers (tenant_id, company_id, id) ON DELETE SET NULL (customer_id)
);

-- What the tills ask for every few seconds: the orders still to do.
CREATE INDEX IF NOT EXISTS online_orders_open_idx
    ON online_orders (tenant_id, company_id, created_at)
    WHERE finished_at IS NULL;
CREATE INDEX IF NOT EXISTS online_orders_created_idx
    ON online_orders (tenant_id, company_id, created_at);
-- The nightly job that empties old contact details, over every company.
CREATE INDEX IF NOT EXISTS online_orders_finished_idx
    ON online_orders (finished_at)
    WHERE finished_at IS NOT NULL AND phone <> '';
CREATE INDEX IF NOT EXISTS online_orders_warehouse_idx ON online_orders (tenant_id, company_id, warehouse_id);
CREATE INDEX IF NOT EXISTS online_orders_register_idx ON online_orders (tenant_id, company_id, register_id);
CREATE INDEX IF NOT EXISTS online_orders_kitchen_ticket_idx ON online_orders (tenant_id, company_id, kitchen_ticket_id);
CREATE INDEX IF NOT EXISTS online_orders_sale_idx ON online_orders (tenant_id, company_id, sale_id);
CREATE INDEX IF NOT EXISTS online_orders_customer_idx ON online_orders (tenant_id, company_id, customer_id);

ALTER TABLE online_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_orders FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON online_orders;
CREATE POLICY tenant_isolation ON online_orders
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
