-- Enforce at most one save-offer discount claim per profile at the database
-- layer so concurrent multi-replica requests or post-Stripe write failures
-- cannot claim the one-time retention discount twice.
--
-- Deduplicate any pre-existing historical rows defensively before creating the
-- partial unique index so migration upgrades remain zero-data-loss and idempotent.
WITH ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY profile_id ORDER BY created_at ASC, id ASC) AS rn
    FROM billing.subscription_events
   WHERE status = 'cancel_intent'
     AND save_offer = 'discount'
     AND profile_id IS NOT NULL
)
UPDATE billing.subscription_events e
   SET save_offer = ''
  FROM ranked r
 WHERE e.id = r.id
   AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS subscription_events_save_offer_discount_uidx
  ON billing.subscription_events (profile_id)
  WHERE status = 'cancel_intent' AND save_offer = 'discount';
