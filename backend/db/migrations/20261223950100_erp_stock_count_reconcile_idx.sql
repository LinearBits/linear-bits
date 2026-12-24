-- Migration: 20261223950100_erp_stock_count_reconcile_idx.sql
--
-- Supports matching late offline sales and return restocks against approved
-- stock count lines without scanning stock_count_items / stock_counts.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE INDEX IF NOT EXISTS stock_counts_approved_wh_idx
    ON stock_counts (tenant_id, company_id, warehouse_id, counted_at)
    WHERE status = 'approved' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS stock_count_items_lookup_idx
    ON stock_count_items (tenant_id, company_id, product_id, COALESCE(product_variant_id, ''), stock_count_id)
    WHERE deleted_at IS NULL;
