-- Migration: 20261223020200_erp_invoice_stock_components.sql
--
-- What each bundle on an issued invoice was made of when it shipped:
-- {"<product id>|<variant id>": [{"quantity", "parts": [{"product_id", "variant_id", "quantity"}]}]},
-- one entry per recipe with how many units left as it. A credit note puts those
-- components back, whatever the bundle has become since, and records the same of
-- what it brought back. A sales delivery (document_kind 'delivery') records the same of what it
-- sent, for the invoice that bills it. credited_document_id is the invoice a credit note's row credits, so
-- the batches its notes already brought back are not given back twice.
-- Runs inside a DO block because sqlc cannot resolve an unqualified
-- suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE invoice_stock_documents ADD COLUMN IF NOT EXISTS components jsonb;
    ALTER TABLE invoice_stock_documents ADD COLUMN IF NOT EXISTS credited_document_id text;
    ALTER TABLE invoice_stock_documents DROP CONSTRAINT IF EXISTS invoice_stock_documents_document_kind_check;
    ALTER TABLE invoice_stock_documents ADD CONSTRAINT invoice_stock_documents_document_kind_check
        CHECK (document_kind IN ('invoice', 'credit_note', 'delivery'));
    CREATE INDEX IF NOT EXISTS invoice_stock_documents_credited_document_id_idx
        ON invoice_stock_documents (tenant_id, company_id, credited_document_id) WHERE credited_document_id IS NOT NULL;
END
$erp$;
