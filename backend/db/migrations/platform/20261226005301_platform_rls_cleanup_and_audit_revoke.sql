-- Migration: platform/20261226005301_platform_rls_cleanup_and_audit_revoke.sql
-- 1. Revoke default PUBLIC EXECUTE on SECURITY DEFINER platform.archive_audit_logs.
-- 2. Clear orphaned FORCE ROW LEVEL SECURITY on Pad-owned platform tables that
--    have no ENABLE ROW LEVEL SECURITY or policy.

REVOKE EXECUTE ON FUNCTION platform.archive_audit_logs(integer, integer) FROM PUBLIC;

ALTER TABLE IF EXISTS platform.admin_feedback_digest_deliveries NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS platform.admin_feedback_digest_settings NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS platform.feedback_saved_replies NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS platform.notification_email_outbox NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS platform.notification_preferences NO FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS platform.product_feedback_screenshots NO FORCE ROW LEVEL SECURITY;
