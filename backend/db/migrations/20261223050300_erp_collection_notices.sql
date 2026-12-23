-- Migration: 20261223050300_erp_collection_notices.sql
--
-- Chasing late payers. Each reminder emailed to a customer is one
-- collection_notices row: the stage it was sent at, the invoices it listed and
-- whether a person or the automatic run sent it. dedupe_key makes a repeated
-- request, or a second run, send nothing more. Calls and promises stay in the
-- customer's own log (customer_interactions), which gains what came of a call
-- about late payment and the day the customer promised to pay.
--
-- Automatic reminders are off: they are a company setting (category
-- collections) nobody has saved yet.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS collection_notices (
    id text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    customer_id text NOT NULL,
    stage text NOT NULL,
    oldest_invoice_id text NOT NULL,
    invoice_ids text[] DEFAULT '{}'::text[] NOT NULL,
    days_overdue integer DEFAULT 0 NOT NULL,
    amount numeric(19,4) DEFAULT 0 NOT NULL,
    to_email text NOT NULL,
    subject text NOT NULL,
    message text NOT NULL,
    automatic boolean DEFAULT false NOT NULL,
    status text DEFAULT 'sending' NOT NULL,
    dedupe_key text NOT NULL,
    attempts integer DEFAULT 1 NOT NULL,
    sent_at timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    created_by_id text,
    CONSTRAINT collection_notices_stage_check CHECK (stage IN ('reminder', 'second_notice', 'final_notice')),
    CONSTRAINT collection_notices_status_check CHECK (status IN ('sending', 'sent', 'failed')),
    CONSTRAINT collection_notices_dedupe_key UNIQUE (tenant_id, company_id, dedupe_key),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS collection_notices_customer_idx
    ON collection_notices (tenant_id, company_id, customer_id, created_at DESC);

ALTER TABLE collection_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_notices FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'collection_notices' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON collection_notices
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

DO $erp$
BEGIN
    ALTER TABLE customer_interactions ADD COLUMN IF NOT EXISTS collection_outcome text;
    ALTER TABLE customer_interactions ADD COLUMN IF NOT EXISTS promised_date date;
    ALTER TABLE customer_interactions DROP CONSTRAINT IF EXISTS customer_interactions_collection_check;
    ALTER TABLE customer_interactions ADD CONSTRAINT customer_interactions_collection_check CHECK (
        (collection_outcome IS NULL OR collection_outcome IN ('promised', 'disputed', 'no_answer', 'other'))
        AND ((promised_date IS NOT NULL) = (collection_outcome IS NOT DISTINCT FROM 'promised'))
    );
    CREATE INDEX IF NOT EXISTS customer_interactions_collection_idx
        ON customer_interactions (tenant_id, company_id, entity_id, created_at DESC)
        WHERE collection_outcome IS NOT NULL;
END
$erp$;
