-- Migration: 20261215064346_erp_coupon_per_customer_limit.sql
-- Created by `npm run new-migration -- erp_coupon_per_customer_limit`
--
-- A coupon may limit how often one customer uses it (max_uses_per_customer).
-- NULL or 0 is no limit, so every existing coupon keeps working as before.
-- Checkout counts the customer's live redemptions of the coupon while it holds
-- the coupon row FOR UPDATE; the index below serves that count.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside a DO block that
-- sqlc does not read.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE coupons ADD COLUMN IF NOT EXISTS max_uses_per_customer integer;

    ALTER TABLE coupons DROP CONSTRAINT IF EXISTS coupons_max_uses_per_customer_check;
    ALTER TABLE coupons ADD CONSTRAINT coupons_max_uses_per_customer_check
        CHECK (max_uses_per_customer IS NULL OR max_uses_per_customer >= 0);

    CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon_customer
        ON coupon_redemptions (tenant_id, coupon_id, customer_id)
        WHERE NOT released AND customer_id IS NOT NULL;
END
$erp$;
