-- Migration: 20261223110100_erp_customer_deposits.sql
--
-- Money taken before the sale. A deposit is a payment of type
-- customer_deposit that names the document it was taken for (reference_type
-- and reference_id: a sales order, an accepted quotation, a booking). It is
-- owed back on the customer credit liability account until it is used, and it
-- never settles another invoice of the customer: every reader of the
-- receivable lists the payment types it counts, and this is not one of them.
--
-- deposit_uses is what became of it: applied to an invoice of its order,
-- refunded, or kept when the order was cancelled. What a deposit still holds
-- is its amount less its live uses. tax_amount is the part of the use that was
-- booked as output tax when the money came in (Settings, Sales & CRM; off by
-- default).
--
-- Sales orders and quotations get what they ask for before the work starts, an
-- amount or a percentage. sales_orders.payment_status had no writer: finance
-- keeps it from here on, and the orders there are get the status their
-- invoices give them.
--
-- An allocation of a deposit to a sales invoice becomes valid
-- (invoice_allocation_validate_source); the rest of that function is as it was.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS deposit_uses (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    deposit_id text NOT NULL,
    kind text NOT NULL,
    amount numeric(19,4) NOT NULL,
    tax_amount numeric(19,4) DEFAULT 0 NOT NULL,
    used_on date NOT NULL,
    invoice_id text,
    allocation_id text,
    refund_id text,
    account_id text,
    reason text,
    idempotency_key text,
    created_at timestamptz DEFAULT now() NOT NULL,
    created_by text,
    voided_at timestamptz,
    voided_by text,
    CONSTRAINT deposit_uses_kind_check CHECK (kind IN ('applied', 'refunded', 'kept')),
    CONSTRAINT deposit_uses_amount_check CHECK (amount > 0 AND tax_amount >= 0 AND tax_amount < amount),
    CONSTRAINT deposit_uses_target_check CHECK (
        (kind = 'applied' AND invoice_id IS NOT NULL AND allocation_id IS NOT NULL AND refund_id IS NULL AND account_id IS NULL)
        OR (kind = 'refunded' AND refund_id IS NOT NULL AND invoice_id IS NULL AND allocation_id IS NULL AND account_id IS NULL)
        OR (kind = 'kept' AND account_id IS NOT NULL AND btrim(COALESCE(reason, '')) <> '' AND invoice_id IS NULL AND allocation_id IS NULL AND refund_id IS NULL)
    ),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT deposit_uses_deposit_fkey FOREIGN KEY (tenant_id, company_id, deposit_id) REFERENCES payments (tenant_id, company_id, id),
    CONSTRAINT deposit_uses_refund_fkey FOREIGN KEY (tenant_id, company_id, refund_id) REFERENCES payments (tenant_id, company_id, id),
    CONSTRAINT deposit_uses_invoice_fkey FOREIGN KEY (tenant_id, company_id, invoice_id) REFERENCES invoices (tenant_id, company_id, id),
    CONSTRAINT deposit_uses_allocation_fkey FOREIGN KEY (allocation_id) REFERENCES invoice_allocations (id),
    CONSTRAINT deposit_uses_account_fkey FOREIGN KEY (tenant_id, company_id, account_id) REFERENCES chart_of_accounts (tenant_id, company_id, id)
);
CREATE INDEX IF NOT EXISTS deposit_uses_deposit_idx ON deposit_uses (tenant_id, company_id, deposit_id);
CREATE INDEX IF NOT EXISTS deposit_uses_refund_idx ON deposit_uses (tenant_id, company_id, refund_id) WHERE refund_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS deposit_uses_invoice_idx ON deposit_uses (tenant_id, company_id, invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS deposit_uses_allocation_idx ON deposit_uses (allocation_id) WHERE allocation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS deposit_uses_account_idx ON deposit_uses (tenant_id, company_id, account_id) WHERE account_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS deposit_uses_idempotency_key
    ON deposit_uses (tenant_id, company_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

ALTER TABLE deposit_uses ENABLE ROW LEVEL SECURITY;
ALTER TABLE deposit_uses FORCE ROW LEVEL SECURITY;

DO $erp$
DECLARE
    document text;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'deposit_uses' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON deposit_uses
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;

    FOREACH document IN ARRAY ARRAY['sales_orders', 'quotations'] LOOP
        EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS deposit_percent numeric(7,4)', document);
        EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS deposit_amount numeric(14,4)', document);
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', document, document || '_deposit_check');
        EXECUTE format(
            'ALTER TABLE %I ADD CONSTRAINT %I CHECK ((deposit_percent IS NULL OR (deposit_percent > 0 AND deposit_percent <= 100)) '
            'AND (deposit_amount IS NULL OR deposit_amount > 0) AND (deposit_percent IS NULL OR deposit_amount IS NULL))',
            document, document || '_deposit_check');
    END LOOP;
END
$erp$;

-- Migrations run as an owner that bypasses row-level security.
UPDATE sales_orders o
SET payment_status = CASE
        WHEN paid.amount >= o.total - 0.00005 AND o.total > 0 THEN 'paid'
        WHEN paid.amount > 0 THEN 'partially_paid'
        ELSE 'unpaid' END
FROM (
    SELECT s.id, COALESCE(SUM(i.amount_paid), 0) AS amount
    FROM sales_orders s
    LEFT JOIN invoices i
      ON i.tenant_id = s.tenant_id AND i.company_id = s.company_id AND i.sales_order_id = s.id
     AND i.deleted_at IS NULL AND i.status IN ('sent', 'partially_paid', 'paid', 'overdue')
     AND COALESCE(i.invoice_type, 'sales') = 'sales'
    GROUP BY s.id
) paid
WHERE paid.id = o.id AND o.payment_status IS NULL;

CREATE OR REPLACE FUNCTION public.invoice_allocation_validate_source(allocation_id text) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    a invoice_allocations%ROWTYPE;
    target_invoice invoices%ROWTYPE;
    payment_row payments%ROWTYPE;
    credit_row invoices%ROWTYPE;
    return_row returns%ROWTYPE;
BEGIN
    SELECT * INTO a FROM invoice_allocations WHERE id = allocation_id;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    SELECT * INTO target_invoice FROM invoices
    WHERE id = a.invoice_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'invoice allocation % has no invoice in its company', a.id
            USING ERRCODE = '23503';
    END IF;
    IF a.voided_at IS NULL AND (target_invoice.deleted_at IS NOT NULL
        OR target_invoice.status NOT IN ('sent', 'partially_paid', 'paid', 'overdue')) THEN
        RAISE EXCEPTION 'live invoice allocation % targets an inactive invoice', a.id
            USING ERRCODE = '23514';
    END IF;

    CASE a.source_type
    WHEN 'payment' THEN
        SELECT * INTO payment_row FROM payments
        WHERE id = a.source_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'invoice allocation % has no payment in its company', a.id
                USING ERRCODE = '23503';
        END IF;
        IF a.voided_at IS NULL AND (
            payment_row.status IS DISTINCT FROM 'completed'
            OR (target_invoice.invoice_type = 'sales' AND (
                payment_row.payment_type IS NULL
                OR payment_row.payment_type NOT IN ('receipt', 'customer_settlement', 'customer_deposit')
                OR payment_row.customer_id IS NULL
                OR payment_row.customer_id IS DISTINCT FROM target_invoice.customer_id))
            OR (target_invoice.invoice_type = 'purchase' AND (
                payment_row.payment_type IS DISTINCT FROM 'disbursement'
                OR payment_row.supplier_id IS NULL
                OR payment_row.supplier_id IS DISTINCT FROM target_invoice.supplier_id))
            OR target_invoice.invoice_type NOT IN ('sales', 'purchase')
        ) THEN
            RAISE EXCEPTION 'live invoice allocation % has an incompatible payment', a.id
                USING ERRCODE = '23514';
        END IF;
    WHEN 'credit_note' THEN
        SELECT * INTO credit_row FROM invoices
        WHERE id = a.source_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'invoice allocation % has no credit note in its company', a.id
                USING ERRCODE = '23503';
        END IF;
        IF a.voided_at IS NULL AND (
            credit_row.deleted_at IS NOT NULL
            OR credit_row.status IS NULL
            OR credit_row.status NOT IN ('sent', 'partially_paid', 'paid', 'overdue')
            OR credit_row.currency IS DISTINCT FROM target_invoice.currency
            OR (target_invoice.invoice_type = 'sales' AND (
                credit_row.invoice_type <> 'credit_note'
                OR credit_row.customer_id IS NULL
                OR credit_row.customer_id IS DISTINCT FROM target_invoice.customer_id))
            OR (target_invoice.invoice_type = 'purchase' AND (
                credit_row.invoice_type <> 'purchase_credit_note'
                OR credit_row.supplier_id IS NULL
                OR credit_row.supplier_id IS DISTINCT FROM target_invoice.supplier_id))
            OR target_invoice.invoice_type NOT IN ('sales', 'purchase')
        ) THEN
            RAISE EXCEPTION 'live invoice allocation % has an incompatible credit note', a.id
                USING ERRCODE = '23514';
        END IF;
    WHEN 'return' THEN
        SELECT * INTO return_row FROM returns
        WHERE id = a.source_id AND tenant_id = a.tenant_id AND company_id = a.company_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'invoice allocation % has no return in its company', a.id
                USING ERRCODE = '23503';
        END IF;
        IF a.voided_at IS NULL AND (
            return_row.deleted_at IS NOT NULL OR return_row.voided_at IS NOT NULL
            OR return_row.status <> 'completed'
            OR target_invoice.invoice_type <> 'sales'
            OR return_row.customer_id IS NULL
            OR return_row.customer_id IS DISTINCT FROM target_invoice.customer_id
        ) THEN
            RAISE EXCEPTION 'live invoice allocation % has an incompatible return', a.id
                USING ERRCODE = '23514';
        END IF;
    ELSE
        RAISE EXCEPTION 'invoice allocation % has invalid source type %', a.id, a.source_type
            USING ERRCODE = '23514';
    END CASE;
END;
$$;
