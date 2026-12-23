-- Migration: 20261223030600_erp_purchase_requests.sql
--
-- Goods someone asked for who does not buy: what, how much, for which
-- warehouse and by when. A buyer turns the request into draft purchase
-- orders, one for each supplier, and every line of it then names its order;
-- or declines it with a reason.

CREATE TABLE IF NOT EXISTS purchase_requests (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    request_number text NOT NULL,
    status text DEFAULT 'submitted' NOT NULL,
    warehouse_id text,
    needed_by date,
    notes text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    decided_by text,
    decided_at timestamptz,
    decision_reason text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    created_by_id text,
    updated_by_id text,
    CONSTRAINT purchase_requests_status_check CHECK (status IN ('submitted', 'ordered', 'declined', 'cancelled')),
    CONSTRAINT purchase_requests_items_check CHECK (jsonb_typeof(items) = 'array'),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT purchase_requests_warehouse_scope_fkey FOREIGN KEY (tenant_id, company_id, warehouse_id)
        REFERENCES warehouses (tenant_id, company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS purchase_requests_number_idx
    ON purchase_requests (tenant_id, company_id, request_number);
CREATE INDEX IF NOT EXISTS purchase_requests_status_idx
    ON purchase_requests (tenant_id, company_id, status, created_at);
CREATE INDEX IF NOT EXISTS purchase_requests_warehouse_idx
    ON purchase_requests (tenant_id, company_id, warehouse_id);

ALTER TABLE purchase_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_requests FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'purchase_requests' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON purchase_requests
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
