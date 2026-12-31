-- Migration: platform/20261231120000_platform_outbox_webhooks.sql
-- Tracks durable HTTP webhook deliveries per isolated service target
-- (linear-learn, linear-erp, linear-jobs) for each durable event row in
-- platform.event_outbox.

CREATE TABLE IF NOT EXISTS platform.event_outbox_deliveries (
    outbox_id bigint NOT NULL REFERENCES platform.event_outbox(id) ON DELETE CASCADE,
    target text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    available_at timestamp with time zone DEFAULT now() NOT NULL,
    leased_until timestamp with time zone,
    delivered_at timestamp with time zone,
    dead_lettered_at timestamp with time zone,
    last_error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT event_outbox_deliveries_pkey PRIMARY KEY (outbox_id, target),
    CONSTRAINT event_outbox_deliveries_target_check CHECK (((length(target) >= 2) AND (length(target) <= 64))),
    CONSTRAINT event_outbox_deliveries_attempts_check CHECK ((attempts >= 0)),
    CONSTRAINT event_outbox_deliveries_state_check CHECK ((NOT ((delivered_at IS NOT NULL) AND (dead_lettered_at IS NOT NULL))))
);

CREATE INDEX IF NOT EXISTS platform_event_outbox_deliveries_due_idx
    ON platform.event_outbox_deliveries USING btree (target, available_at, outbox_id)
    WHERE ((delivered_at IS NULL) AND (dead_lettered_at IS NULL));
