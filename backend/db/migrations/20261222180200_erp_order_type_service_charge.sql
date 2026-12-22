-- Migration: 20261222180200_erp_order_type_service_charge.sql
--
-- How a table-service order leaves the kitchen (dine in, takeaway, delivery),
-- on its kitchen tickets and on the sale that pays it. NULL on counter sales
-- and on everything booked before this migration.
--
-- A service charge at the till is income of its own: every company that books
-- sales gets the new service_charge_revenue posting account, mapped to the
-- account its sales go to until it picks another in Settings, Finance,
-- Default accounts.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside DO blocks that sqlc
-- does not read.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
DECLARE
    target text;
BEGIN
    ALTER TABLE sales ADD COLUMN IF NOT EXISTS order_type text;
    ALTER TABLE pos_kitchen_tickets ADD COLUMN IF NOT EXISTS order_type text;

    FOREACH target IN ARRAY ARRAY['sales', 'pos_kitchen_tickets'] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass(target) AND conname = target || '_order_type_check'
        ) THEN
            EXECUTE format(
                'ALTER TABLE %I ADD CONSTRAINT %I CHECK (order_type IS NULL OR order_type IN (''dine_in'', ''takeaway'', ''delivery'')) NOT VALID',
                target, target || '_order_type_check');
            EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', target, target || '_order_type_check');
        END IF;
    END LOOP;
END
$erp$;

DO $erp$
BEGIN
    INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
    SELECT p.tenant_id, p.company_id, 'service_charge_revenue', p.account_id
    FROM posting_accounts p
    WHERE p.symbol = 'sales_revenue'
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
END
$erp$;
