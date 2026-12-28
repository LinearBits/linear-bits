CREATE OR REPLACE VIEW billing.unified_revenue_ledger WITH (security_invoker='true') AS
 SELECT 'pad_stripe'::text AS source,
    p.stripe_object_id AS external_id,
    p.kind AS entry_kind,
    COALESCE(p.erp_tenant_id, '00000000-0000-4000-8000-000000000001'::uuid) AS tenant_id,
        CASE
            WHEN (p.kind = 'refund'::text) THEN (- p.amount_minor)
            ELSE p.amount_minor
        END AS amount_minor,
    lower(p.currency) AS currency,
    p.erp_invoice_id,
    p.erp_invoice_number,
        CASE
            WHEN (p.posted_at IS NOT NULL) THEN 'posted'::text
            ELSE 'pending'::text
        END AS status,
    p.occurred_at,
    p.posted_at
   FROM billing.erp_revenue_postings p;
