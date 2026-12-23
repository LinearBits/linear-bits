-- Migration: 20261223190200_erp_einvoices.sql
--
-- The electronic form of issued invoices and credit notes (UBL 2.1 XML), and
-- the item code a product carries on it.
--
-- einvoice_documents keeps each one as it was made. One of an invoice counts at
-- a time: making it again, or cancelling the invoice, withdraws the one before.
-- provider says who it goes through; 'download' is a file the company passes on
-- itself, which stays 'ready'. 'submitted', 'accepted' and 'rejected' are what
-- a provider that hands it to somebody reports.
--
-- content is empty once the customer's name is erased from the invoice.
--
-- customer_id holds no foreign key: customers belong to another suite.
--
-- products.item_code is the product's number in the classification
-- item_code_list names (hs, cpv, unspsc or other).
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves them to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS einvoice_documents (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    invoice_id text NOT NULL,
    customer_id text,
    document_type text NOT NULL,
    document_number text NOT NULL,
    document_date date NOT NULL,
    provider text NOT NULL,
    state text DEFAULT 'ready' NOT NULL,
    content text DEFAULT '' NOT NULL,
    content_hash text NOT NULL,
    provider_reference text DEFAULT '' NOT NULL,
    provider_messages jsonb DEFAULT '[]'::jsonb NOT NULL,
    made_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT einvoice_documents_type_check CHECK (document_type IN ('invoice', 'credit_note')),
    CONSTRAINT einvoice_documents_state_check CHECK (state IN ('ready', 'submitted', 'accepted', 'rejected', 'withdrawn')),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT einvoice_documents_invoice_fkey FOREIGN KEY (tenant_id, company_id, invoice_id)
        REFERENCES invoices (tenant_id, company_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS einvoice_documents_live_key
    ON einvoice_documents (tenant_id, company_id, invoice_id) WHERE state <> 'withdrawn';
CREATE INDEX IF NOT EXISTS einvoice_documents_invoice_idx
    ON einvoice_documents (tenant_id, company_id, invoice_id);
CREATE INDEX IF NOT EXISTS einvoice_documents_customer_idx
    ON einvoice_documents (tenant_id, customer_id) WHERE customer_id IS NOT NULL;

DO $erp$
BEGIN
    EXECUTE 'ALTER TABLE einvoice_documents ENABLE ROW LEVEL SECURITY';
    EXECUTE 'ALTER TABLE einvoice_documents FORCE ROW LEVEL SECURITY';
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'einvoice_documents' AND policyname = 'tenant_isolation') THEN
        EXECUTE 'CREATE POLICY tenant_isolation ON einvoice_documents USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)';
    END IF;

    ALTER TABLE products ADD COLUMN IF NOT EXISTS item_code text;
    ALTER TABLE products ADD COLUMN IF NOT EXISTS item_code_list text;
END
$erp$;
