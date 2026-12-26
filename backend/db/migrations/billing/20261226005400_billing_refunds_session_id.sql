-- Migration: billing/20261226005400_billing_refunds_session_id.sql
-- Store the matching Stripe checkout session id (cs_...) on billing.refunds so
-- ERP revenue postings link refunds and disputes directly to the posted sales
-- invoice (whose external_ref is cs_...).

ALTER TABLE billing.refunds
    ADD COLUMN IF NOT EXISTS stripe_session_id text DEFAULT ''::text NOT NULL;

ALTER TABLE billing.refunds DROP CONSTRAINT IF EXISTS refunds_stripe_session_id_check;
ALTER TABLE billing.refunds ADD CONSTRAINT refunds_stripe_session_id_check
    CHECK ((length(stripe_session_id) <= 120));

CREATE INDEX IF NOT EXISTS idx_billing_refunds_session
    ON billing.refunds (stripe_session_id)
    WHERE (stripe_session_id <> ''::text);
