-- Migration: 20261223120200_erp_rma_receive_and_settle.sql
--
-- What happens after a return request (RMA) is approved: the goods arrive, the
-- customer is given their money, credit or replacement, and the request closes.
--
-- rma_requests.sale_id or invoice_id is what the customer bought the goods on.
-- The return, credit note, refund payment and order the request ended in are
-- kept by id and number: they belong to other apps, so no foreign key.
--
-- rma_items.source_line is the line of that sale or invoice, from 0. received
-- lists what arrived of the line, by condition and by where it goes: one line
-- may come back part good and part broken.
--
-- stock_adjustments.source_type and source_id say which document's returned
-- goods an adjustment scrapped or sent back to the supplier, so that voiding
-- the document puts them back first.

DO $erp$
BEGIN
    ALTER TABLE rma_requests
        ADD COLUMN IF NOT EXISTS sale_id text,
        ADD COLUMN IF NOT EXISTS invoice_id text,
        ADD COLUMN IF NOT EXISTS source_number text,
        ADD COLUMN IF NOT EXISTS currency text,
        ADD COLUMN IF NOT EXISTS received_at timestamptz,
        ADD COLUMN IF NOT EXISTS received_by_id text,
        ADD COLUMN IF NOT EXISTS resolution text,
        ADD COLUMN IF NOT EXISTS restocking_fee_percent numeric(7,4),
        ADD COLUMN IF NOT EXISTS restocking_fee numeric(14,4),
        ADD COLUMN IF NOT EXISTS credited_total numeric(14,4),
        ADD COLUMN IF NOT EXISTS return_id text,
        ADD COLUMN IF NOT EXISTS return_number text,
        ADD COLUMN IF NOT EXISTS credit_note_id text,
        ADD COLUMN IF NOT EXISTS credit_note_number text,
        ADD COLUMN IF NOT EXISTS refund_payment_id text,
        ADD COLUMN IF NOT EXISTS refund_payment_number text,
        ADD COLUMN IF NOT EXISTS replacement_order_id text,
        ADD COLUMN IF NOT EXISTS replacement_order_number text,
        ADD COLUMN IF NOT EXISTS closed_at timestamptz,
        ADD COLUMN IF NOT EXISTS closed_by_id text,
        ADD COLUMN IF NOT EXISTS close_reason text;

    ALTER TABLE rma_requests DROP CONSTRAINT IF EXISTS rma_requests_status_check;
    ALTER TABLE rma_requests ADD CONSTRAINT rma_requests_status_check CHECK (
        status IN ('draft', 'submitted', 'approved', 'rejected', 'received', 'closed'));
    ALTER TABLE rma_requests DROP CONSTRAINT IF EXISTS rma_requests_source_check;
    ALTER TABLE rma_requests ADD CONSTRAINT rma_requests_source_check CHECK (
        sale_id IS NULL OR invoice_id IS NULL);
    ALTER TABLE rma_requests DROP CONSTRAINT IF EXISTS rma_requests_resolution_check;
    ALTER TABLE rma_requests ADD CONSTRAINT rma_requests_resolution_check CHECK (
        resolution IS NULL OR resolution IN ('refund', 'store_credit', 'credit_note', 'replacement', 'none'));

    CREATE INDEX IF NOT EXISTS rma_requests_sale_idx
        ON rma_requests (tenant_id, company_id, sale_id) WHERE sale_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS rma_requests_invoice_idx
        ON rma_requests (tenant_id, company_id, invoice_id) WHERE invoice_id IS NOT NULL;

    ALTER TABLE rma_items
        ADD COLUMN IF NOT EXISTS product_variant_id text,
        ADD COLUMN IF NOT EXISTS source_line integer,
        ADD COLUMN IF NOT EXISTS received_quantity numeric(14,4),
        ADD COLUMN IF NOT EXISTS received jsonb;
    ALTER TABLE rma_items DROP CONSTRAINT IF EXISTS rma_items_received_check;
    ALTER TABLE rma_items ADD CONSTRAINT rma_items_received_check CHECK (
        (received IS NULL OR jsonb_typeof(received) = 'array')
        AND (received_quantity IS NULL OR received_quantity >= 0)
        AND (source_line IS NULL OR source_line >= 0));

    ALTER TABLE stock_adjustments
        ADD COLUMN IF NOT EXISTS source_type text,
        ADD COLUMN IF NOT EXISTS source_id text;
    CREATE INDEX IF NOT EXISTS stock_adjustments_source_idx
        ON stock_adjustments (tenant_id, company_id, source_id) WHERE source_id IS NOT NULL;
END
$erp$;
