-- Migration: 20261223930100_erp_set_aside_bundles.sql
--
-- What each bundle of a layaway was made of when its goods were set aside
-- (document_kind 'set_aside', document_id the sales order), in the format of
-- 20261223020200: the customer is handed those goods, whatever the bundle has
-- become since.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE invoice_stock_documents DROP CONSTRAINT IF EXISTS invoice_stock_documents_document_kind_check;
    ALTER TABLE invoice_stock_documents ADD CONSTRAINT invoice_stock_documents_document_kind_check
        CHECK (document_kind IN ('invoice', 'credit_note', 'delivery', 'set_aside'));
END
$erp$;
