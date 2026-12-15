-- Migration: 20261208202000_notifications_extensible_source_module.sql
-- Relax kernel.notifications.source_module from a fixed enum list to any valid
-- lowercase module identifier so plug-and-play extensions can emit unified notifications.

ALTER TABLE kernel.notifications
  DROP CONSTRAINT IF EXISTS notifications_source_module_check;

ALTER TABLE kernel.notifications
  ADD CONSTRAINT notifications_source_module_check
  CHECK (source_module ~ '^[a-z][a-z0-9_-]{0,48}$');
