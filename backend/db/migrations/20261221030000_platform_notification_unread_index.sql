-- Migration: 20261221030000_platform_notification_unread_index.sql
-- The notification badge counts one profile's unread rows on every page load
-- and window focus. idx_notifications_profile_unread keeps read and archived
-- rows too, so that count visited a member's whole notification history. This
-- index holds only the rows the badge counts, with the source module each
-- product scope filters on. Writes wait while it builds; reads do not.

CREATE INDEX IF NOT EXISTS idx_notifications_profile_unread_source
  ON kernel.notifications (profile_id, source_module)
  WHERE profile_id IS NOT NULL AND deleted_at IS NULL AND NOT archived AND NOT is_read;
