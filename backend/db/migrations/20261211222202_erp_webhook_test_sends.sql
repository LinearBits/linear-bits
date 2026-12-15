-- Migration: 20261211222202_erp_webhook_test_sends.sql
-- Created by `npm run new-migration -- erp_webhook_test_sends`
--
-- A webhook can be sent a test event from Access > Webhooks. The attempt is
-- written to the webhook's delivery log like any other, marked is_test so the
-- log can show it as a test and leave it out of delivered and failed counts.
-- A test is never queued, retried or dead-lettered.
--
-- The table is written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout, inside a DO block because sqlc cannot resolve an unqualified suite
-- table in ALTER TABLE (see docs/DATABASE.md).

DO $erp$
BEGIN
    ALTER TABLE webhook_logs
        ADD COLUMN IF NOT EXISTS is_test boolean DEFAULT false NOT NULL;
END
$erp$;
