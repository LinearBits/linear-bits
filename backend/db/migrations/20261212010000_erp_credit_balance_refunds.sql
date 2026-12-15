-- Migration: 20261212010000_erp_credit_balance_refunds.sql
--
-- A customer's or supplier's credit balance can be paid back (finance
-- refundCredit). The refund is a payment: customer_refund (money out to a
-- customer) or supplier_refund (money in from a supplier). It consumes the
-- credits it pays back, oldest first: what is left of an issued credit note,
-- and the unapplied part of a receipt, settlement or supplier payment. Each
-- consumption is a row here, live until the refund is voided. Amounts are in
-- the credit's currency, which is the refund's.
--
-- A credit note's balance_due goes down with its consumption, as when it is
-- applied to an invoice. A payment's unapplied part is its amount less what
-- it settled (invoice_allocations) and what was refunded from it (this
-- table), so party_open_balance subtracts both.
--
-- The table is written unqualified so it resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves it to the finance schema.

CREATE TABLE IF NOT EXISTS credit_refund_allocations (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    refund_id text NOT NULL,
    source_type text NOT NULL,
    source_id text NOT NULL,
    amount numeric(19,4) NOT NULL,
    allocated_on date NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    created_by text,
    voided_at timestamptz,
    CONSTRAINT credit_refund_allocations_amount_check CHECK (amount > 0),
    CONSTRAINT credit_refund_allocations_source_type_check CHECK (source_type IN ('credit_note', 'payment')),
    CONSTRAINT credit_refund_allocations_source_id_check CHECK (btrim(source_id) <> ''),
    CONSTRAINT credit_refund_allocations_refund_id_fkey FOREIGN KEY (refund_id) REFERENCES payments (id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

-- What a refund consumed (its void restores these), and the live consumption
-- of a credit (its unapplied part, the open items, the party balance).
CREATE INDEX IF NOT EXISTS credit_refund_allocations_refund_id_idx
    ON credit_refund_allocations (refund_id);
CREATE INDEX IF NOT EXISTS credit_refund_allocations_live_source_idx
    ON credit_refund_allocations (tenant_id, company_id, source_type, source_id)
    WHERE voided_at IS NULL;
CREATE INDEX IF NOT EXISTS credit_refund_allocations_tenant_id_company_id_idx
    ON credit_refund_allocations (tenant_id, company_id);

ALTER TABLE credit_refund_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_refund_allocations FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'credit_refund_allocations' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON credit_refund_allocations
            USING (((current_setting('app.bypass_rls'::text, true) = 'true'::text) OR (tenant_id = (NULLIF(current_setting('app.tenant_id'::text, true), ''::text))::uuid)));
    END IF;
END
$erp$;

-- What a party owes (receivable) or is owed (payable) from its open items:
-- issued documents at their balance, less the unapplied part of its payments.
-- Refund payments are not listed: they count only through what they consumed.
CREATE OR REPLACE FUNCTION public.party_open_balance(p_tenant uuid, p_company text, p_side text, p_party text) RETURNS numeric
    LANGUAGE sql STABLE
    AS $$
    SELECT COALESCE((
        SELECT SUM(CASE WHEN COALESCE(i.invoice_type, 'sales') IN ('credit_note', 'purchase_credit_note') THEN -1 ELSE 1 END
                   * i.balance_due * COALESCE(NULLIF(i.exchange_rate, 0), 1))
        FROM invoices i
        WHERE i.tenant_id = p_tenant AND i.company_id = p_company AND i.deleted_at IS NULL
          AND COALESCE(i.status, '') NOT IN ('draft', 'cancelled', 'canceled', 'voided', 'void')
          AND CASE WHEN p_side = 'payable'
                   THEN i.supplier_id = p_party AND i.invoice_type IN ('purchase', 'purchase_credit_note')
                   ELSE i.customer_id = p_party AND COALESCE(i.invoice_type, 'sales') IN ('sales', 'credit_note') END
    ), 0) - COALESCE((
        SELECT SUM((p.amount - COALESCE((
                    SELECT SUM(r.amount) FROM credit_refund_allocations r
                    WHERE r.tenant_id = p.tenant_id AND r.company_id = p.company_id
                      AND r.source_type = 'payment' AND r.source_id = p.id AND r.voided_at IS NULL), 0))
                   * COALESCE(NULLIF(p.exchange_rate, 0), 1)
                   - COALESCE((
                    SELECT SUM(a.amount * CASE
                        WHEN COALESCE(NULLIF(upper(btrim(i.currency)), ''), upper(btrim(c.currency))) =
                             COALESCE(NULLIF(upper(btrim(p.currency)), ''), upper(btrim(c.currency)))
                        THEN COALESCE(NULLIF(p.exchange_rate, 0), 1)
                        ELSE COALESCE(NULLIF(i.exchange_rate, 0), 1)
                    END)
                    FROM invoice_allocations a
                    JOIN invoices i ON i.id = a.invoice_id AND i.tenant_id = a.tenant_id AND i.company_id = a.company_id
                    WHERE a.tenant_id = p.tenant_id AND a.company_id = p.company_id
                      AND a.source_type = 'payment' AND a.source_id = p.id AND a.voided_at IS NULL), 0))
        FROM payments p
        JOIN companies c ON c.id = p.company_id AND c.tenant_id = p.tenant_id
        WHERE p.tenant_id = p_tenant AND p.company_id = p_company AND p.deleted_at IS NULL
          AND p.status = 'completed' AND p.voided_at IS NULL AND NOT COALESCE(p.voided, false)
          AND CASE WHEN p_side = 'payable'
                   THEN p.supplier_id = p_party AND p.payment_type = 'disbursement'
                   ELSE p.customer_id = p_party AND p.payment_type IN ('receipt', 'customer_settlement') END
    ), 0)
$$;
