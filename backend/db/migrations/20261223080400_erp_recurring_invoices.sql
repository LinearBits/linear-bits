-- Migration: 20261223080400_erp_recurring_invoices.sql
--
-- Invoices that repeat: rent, a retainer, maintenance. recurring_invoices holds
-- what each invoice says (customer, lines, terms), how often it is made and the
-- day of the next one. An hourly job makes the invoices that are due, issued or
-- as drafts, and moves next_date on in the same transaction.
--
-- anchor_day is the day of the month the schedule runs on (31 is the last day),
-- so one on the 31st comes back to it after a shorter month.
--
-- source_invoice_id is the invoice it was made from. One invoice has one such
-- schedule that has not ended, so asking twice does not bill twice.
--
-- problem says why the invoice that is due could not be made; the job tries
-- again every hour.
--
-- recurring_invoice_runs is what each one made, one row per period, so a period
-- is never billed twice. The invoices are named without a foreign key: a draft
-- one may be deleted.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS recurring_invoices (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    status text DEFAULT 'active' NOT NULL,
    customer_id text NOT NULL,
    customer_name text,
    frequency text DEFAULT 'monthly' NOT NULL,
    next_date date NOT NULL,
    end_date date,
    anchor_day integer,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    discount numeric(19,4),
    currency text,
    payment_terms text,
    reference text,
    notes text,
    terms text,
    warehouse_id text,
    auto_issue boolean DEFAULT true NOT NULL,
    auto_email boolean DEFAULT false NOT NULL,
    source_invoice_id text,
    last_invoice_id text,
    last_run_on date,
    problem text,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    deleted_at timestamptz,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT recurring_invoices_name_check CHECK (length(btrim(name)) > 0),
    CONSTRAINT recurring_invoices_status_check CHECK (status IN ('active', 'paused', 'ended')),
    CONSTRAINT recurring_invoices_frequency_check CHECK (frequency IN ('weekly', 'monthly', 'quarterly', 'yearly')),
    CONSTRAINT recurring_invoices_anchor_check CHECK (anchor_day IS NULL OR anchor_day BETWEEN 1 AND 31),
    CONSTRAINT recurring_invoices_items_check CHECK (jsonb_typeof(items) = 'array'),
    CONSTRAINT recurring_invoices_email_check CHECK (NOT auto_email OR auto_issue),
    CONSTRAINT recurring_invoices_owner_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT recurring_invoices_customer_scope_fkey FOREIGN KEY (tenant_id, company_id, customer_id)
        REFERENCES customers (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS recurring_invoices_company_idx
    ON recurring_invoices (tenant_id, company_id, status, next_date);
CREATE INDEX IF NOT EXISTS recurring_invoices_customer_idx
    ON recurring_invoices (tenant_id, company_id, customer_id);
CREATE INDEX IF NOT EXISTS recurring_invoices_due_idx
    ON recurring_invoices (next_date) WHERE status = 'active' AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS recurring_invoices_source_key
    ON recurring_invoices (tenant_id, company_id, source_invoice_id) WHERE status <> 'ended' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS recurring_invoice_runs (
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    recurring_invoice_id text NOT NULL,
    period date NOT NULL,
    invoice_id text NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT recurring_invoice_runs_pkey PRIMARY KEY (tenant_id, company_id, recurring_invoice_id, period),
    CONSTRAINT recurring_invoice_runs_recurring_scope_fkey FOREIGN KEY (tenant_id, company_id, recurring_invoice_id)
        REFERENCES recurring_invoices (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS recurring_invoice_runs_invoice_idx
    ON recurring_invoice_runs (tenant_id, company_id, invoice_id);

ALTER TABLE recurring_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE recurring_invoice_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_invoice_runs FORCE ROW LEVEL SECURITY;

DO $erp$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['recurring_invoices', 'recurring_invoice_runs'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = t AND policyname = 'tenant_isolation') THEN
            EXECUTE format(
                'CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
        END IF;
    END LOOP;
END
$erp$;
