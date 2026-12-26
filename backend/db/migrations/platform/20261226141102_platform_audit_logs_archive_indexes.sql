-- Migration: platform/20261226141102_platform_audit_logs_archive_indexes.sql
-- platform/001_platform_schema.sql created platform.audit_logs_archive using
-- LIKE platform.audit_logs INCLUDING ALL before adding the three secondary
-- indexes to platform.audit_logs. Create the matching indexes on the archive
-- so platform.audit_log_history and GDPR erasure avoid sequential scans.

CREATE INDEX IF NOT EXISTS platform_audit_logs_archive_actor_created_idx
    ON platform.audit_logs_archive USING btree (actor_profile_id, created_at DESC)
    WHERE (actor_profile_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS platform_audit_logs_archive_created_idx
    ON platform.audit_logs_archive USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS platform_audit_logs_archive_resource_record_idx
    ON platform.audit_logs_archive USING btree (resource, record_id, created_at DESC);
