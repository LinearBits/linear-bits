-- Migration: 20261208012339_notification_email_outbox_dedupe_per_recipient.sql
-- Created by `npm run new-migration -- notification_email_outbox_dedupe_per_recipient`
--
-- 008 declared kernel.notification_email_outbox.dedupe_key UNIQUE across the
-- whole table, but the keys are per event, not per recipient
-- ("review-digest:<date>", "progress-summary:<week>", "course.completed:<course>",
-- "product-update:<campaign>"). Enqueue inserts with ON CONFLICT DO NOTHING, so
-- the first recipient's row claimed the key and every other learner's email
-- was silently dropped. linear_job.notification_email_outbox (006) scoped the
-- key to the recipient; this restores that scope here.
--
-- Rows already present satisfy the narrower index, so no backfill is needed.
-- The (event, dedupe_key) index keeps the per-campaign delivery counts in
-- admin product updates indexed now that the column constraint is gone.

ALTER TABLE kernel.notification_email_outbox
  DROP CONSTRAINT IF EXISTS notification_email_outbox_dedupe_key_key;

CREATE UNIQUE INDEX IF NOT EXISTS notification_email_outbox_recipient_dedupe_key
  ON kernel.notification_email_outbox (
    profile_id,
    COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid),
    workspace,
    event,
    dedupe_key
  );

CREATE INDEX IF NOT EXISTS notification_email_outbox_event_dedupe_key_idx
  ON kernel.notification_email_outbox (event, dedupe_key);
