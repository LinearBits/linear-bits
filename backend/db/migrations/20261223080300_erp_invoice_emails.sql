-- Migration: 20261223080300_erp_invoice_emails.sql
--
-- An invoice's email to its customer. One row per invoice says where it stands:
-- waiting to be sent, sent (to whom and when), or not sent and why. An invoice
-- that a subscription or a recurring invoice issued is queued here in the
-- transaction that issued it, and sent afterwards by a job, so an invoice that
-- was rolled back is never sent and none is sent twice. A person who emails an
-- invoice is recorded on the same row.
--
-- invoice_id holds no foreign key: invoices belong to another suite.
--
-- customer_subscriptions gets the terms its invoices fall due by (blank keeps
-- what they did: due on the day they are issued) and whether they are emailed:
-- 'company' follows the company's setting, which is off.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS invoice_emails (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    invoice_id text NOT NULL,
    state text DEFAULT 'queued' NOT NULL,
    notify_user_id text,
    sent_to text,
    sent_at timestamptz,
    attempts integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamptz DEFAULT now() NOT NULL,
    problem text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT invoice_emails_state_check CHECK (state IN ('queued', 'sending', 'sent', 'failed')),
    CONSTRAINT invoice_emails_sent_check CHECK (state <> 'sent' OR (sent_to IS NOT NULL AND sent_at IS NOT NULL)),
    CONSTRAINT invoice_emails_failed_check CHECK (state <> 'failed' OR problem IS NOT NULL),
    CONSTRAINT invoice_emails_invoice_key UNIQUE (tenant_id, company_id, invoice_id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS invoice_emails_waiting_idx
    ON invoice_emails (next_attempt_at) WHERE state IN ('queued', 'sending');

ALTER TABLE invoice_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_emails FORCE ROW LEVEL SECURITY;

DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'invoice_emails' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON invoice_emails
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;

    ALTER TABLE customer_subscriptions ADD COLUMN IF NOT EXISTS payment_terms text;
    ALTER TABLE customer_subscriptions ADD COLUMN IF NOT EXISTS email_invoices text DEFAULT 'company' NOT NULL;
    ALTER TABLE customer_subscriptions DROP CONSTRAINT IF EXISTS customer_subscriptions_email_invoices_check;
    ALTER TABLE customer_subscriptions ADD CONSTRAINT customer_subscriptions_email_invoices_check
        CHECK (email_invoices IN ('company', 'yes', 'no'));
END
$erp$;
