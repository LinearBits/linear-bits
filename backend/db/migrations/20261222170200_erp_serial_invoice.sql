-- Migration: 20261222170200_erp_serial_invoice.sql
--
-- A serial number sold on an invoice names that invoice, as one sold at the
-- till names its sale (sale_id). A credit note takes back only serials its
-- invoice sold, and voiding the invoice makes them available again.
--
-- Runs inside a DO block because sqlc cannot resolve an unqualified suite
-- table (see docs/DATABASE.md). invoices belongs to another suite, so there is
-- no foreign key.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE serial_numbers ADD COLUMN IF NOT EXISTS invoice_id text;
    CREATE INDEX IF NOT EXISTS serial_numbers_invoice_id_idx ON serial_numbers (invoice_id) WHERE invoice_id IS NOT NULL;
END
$erp$;
