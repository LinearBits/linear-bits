-- Migration: 20261222140300_erp_fixed_asset_source_bill.sql
--
-- The supplier bill line that bought a fixed asset. A line buys one asset.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE fixed_assets
        ADD COLUMN IF NOT EXISTS source_invoice_id   text,
        ADD COLUMN IF NOT EXISTS source_invoice_line integer;

    CREATE UNIQUE INDEX IF NOT EXISTS fixed_assets_source_invoice_line_uidx
        ON fixed_assets (tenant_id, company_id, source_invoice_id, source_invoice_line)
        WHERE source_invoice_id IS NOT NULL;
END
$erp$;
