-- Migration: 20261207141327_erp_parked_order_context.sql
-- Created by `npm run new-migration -- erp_parked_order_context`
--
-- A parked POS order keeps what the till knew about it besides its lines: the
-- dining table it is on, the kitchen tickets already fired for it, and the
-- coupon typed on it. Recalling the order on another register then still
-- settles those tickets and frees the table when it is paid.
--
-- order_context is null for an order with none of these, otherwise an object:
-- {"table": {"id", "label", "guestCount"}, "ticketIds": [...], "couponCode"}.
--
-- The table is written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout, inside a DO block because sqlc cannot resolve an unqualified suite
-- table in ALTER TABLE (see docs/DATABASE.md).

DO $erp$
BEGIN
    ALTER TABLE parked_orders
        ADD COLUMN IF NOT EXISTS order_context jsonb DEFAULT 'null'::jsonb NOT NULL
            CONSTRAINT parked_orders_order_context_check
            CHECK (jsonb_typeof(order_context) IN ('object', 'null'));
END
$erp$;
