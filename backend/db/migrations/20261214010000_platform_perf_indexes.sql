-- Migration: 20261214010000_platform_perf_indexes.sql
-- Created by `npm run new-migration -- platform_perf_indexes`
--
-- Additive performance indexes and O(1) daily run-mint counter for platform
-- schemas (public, billing, linear_job, and Pad-owned unified tables in
-- kernel/crm_ops):
--   - F002: Covering index on public.ai_usage_ledger (replaces non-covering prefix).
--   - F009: Partial index on exhausted billing.meter_balances for quota drip.
--   - F012: Webhook listing/backlog indexes on resend_webhook_events & stripe_webhook_events.
--   - F013: Retention sweeper indexes on finished outbox/digest/campaign rows.
--   - F014: O(1) daily counter table public.run_token_mint_days + delete sync trigger.
--   - F063: Cursor pagination index on linear_job.jobtrace_notifications.
--   - F064: Mailbox pagination index on linear_job.jobtrace_email_messages (replaces prefix).

-- F002: Covering index for month-to-date AI spend sums (index-only scan).
CREATE INDEX IF NOT EXISTS idx_ai_usage_ledger_occurred_cost
    ON public.ai_usage_ledger (occurred_at DESC)
    INCLUDE (cost_cents);
DROP INDEX IF EXISTS public.ai_usage_ledger_occurred_idx;

-- F009: Partial index for exhausted meter lookup in learndrip.sendQuotaExhausted.
CREATE INDEX IF NOT EXISTS idx_meter_balances_exhausted_updated
    ON billing.meter_balances (meter_key, updated_at)
    WHERE balance <= 0;

-- F012: Webhook admin listing and backlog alert indexes.
CREATE INDEX IF NOT EXISTS idx_resend_webhook_events_processed_id
    ON linear_job.resend_webhook_events (processed_at DESC, event_id DESC);

CREATE INDEX IF NOT EXISTS idx_billing_stripe_webhook_events_processed_id
    ON billing.stripe_webhook_events (processed_at DESC NULLS LAST, event_id DESC);

CREATE INDEX IF NOT EXISTS idx_billing_stripe_webhook_events_backlog
    ON billing.stripe_webhook_events (processed_at DESC)
    WHERE status IN ('processing', 'failed') AND dismissed_at IS NULL;

-- F013: Retention sweeper partial/expression indexes.
CREATE INDEX IF NOT EXISTS idx_notification_email_outbox_finished_at
    ON kernel.notification_email_outbox ((coalesce(delivered_at, dead_lettered_at, suppressed_at)))
    WHERE coalesce(delivered_at, dead_lettered_at, suppressed_at) IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calendly_booking_outbox_finished_at
    ON crm_ops.calendly_booking_outbox ((coalesce(delivered_at, dead_lettered_at)))
    WHERE coalesce(delivered_at, dead_lettered_at) IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_admin_feedback_digest_deliveries_retention
    ON crm_ops.admin_feedback_digest_deliveries (created_at)
    WHERE status IN ('sent', 'failed', 'suppressed');

CREATE INDEX IF NOT EXISTS idx_admin_product_update_campaigns_retention
    ON public.admin_product_update_campaigns (created_at)
    WHERE status IN ('prepared', 'failed');

-- F014: O(1) atomic daily global run-mint counter table.
CREATE TABLE IF NOT EXISTS public.run_token_mint_days (
    day date PRIMARY KEY,
    count integer NOT NULL DEFAULT 0 CONSTRAINT run_token_mint_days_count_check CHECK (count >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.run_token_mint_days IS 'O(1) daily global sum of run_token_mints across all profiles for CODE_RUN_DAILY_GLOBAL_MAX.';

INSERT INTO public.run_token_mint_days (day, count)
SELECT day, COALESCE(SUM(count), 0)::integer
FROM public.run_token_mints
GROUP BY day
ON CONFLICT (day) DO UPDATE
SET count = EXCLUDED.count,
    updated_at = now();

CREATE OR REPLACE FUNCTION public.run_token_mints_sync_day_delete() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = pg_catalog, public
    AS $$
BEGIN
    IF OLD.count > 0 THEN
        UPDATE public.run_token_mint_days
           SET count = GREATEST(count - OLD.count, 0),
               updated_at = now()
         WHERE day = OLD.day;
    END IF;
    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_run_token_mints_sync_day_delete ON public.run_token_mints;
CREATE TRIGGER trg_run_token_mints_sync_day_delete
    AFTER DELETE ON public.run_token_mints
    FOR EACH ROW EXECUTE FUNCTION public.run_token_mints_sync_day_delete();

-- F063: Cursor pagination index on linear_job.jobtrace_notifications.
CREATE INDEX IF NOT EXISTS idx_jobtrace_notifications_profile_id
    ON linear_job.jobtrace_notifications (profile_id, id);

-- F064: Mailbox listing index on linear_job.jobtrace_email_messages; replaces
-- the single-column (profile_id) FK index since (profile_id) is a leading prefix.
CREATE INDEX IF NOT EXISTS idx_jobtrace_email_messages_profile_received_id
    ON linear_job.jobtrace_email_messages (profile_id, received_at DESC, id DESC);
DROP INDEX IF EXISTS linear_job.jobtrace_email_messages_profile_id_idx;
