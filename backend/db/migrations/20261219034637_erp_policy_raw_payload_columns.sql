-- Migration: 20261219034637_erp_policy_raw_payload_columns.sql
--
-- Add jsonb raw_payload columns to ERP tables whose decision-table policy hooks
-- and renewal/dunning jobs read or persist policy outputs and decision provenance
-- in raw_payload:
--   - commerce.rma_requests            (rma/service/lifecycle.go)
--   - people.timesheets                (timesheets/service/lifecycle.go)
--   - crm_ops.appointments             (bookings/service/cancellation_policy_logic.go, lifecycle.go)
--   - crm_ops.customer_subscriptions   (subscriptions/service/renewal_job.go)
--   - crm_ops.support_cases            (support/service/sla_policy_logic.go)
--   - crm_ops.tickets                  (tickets/service/sla_policy_logic.go)
--
-- Adding a jsonb column with a constant NOT NULL DEFAULT '{}'::jsonb is
-- metadata-only in PostgreSQL 11+ (no table rewrite).
-- SET LOCAL search_path supports both suite-schema and public-only layouts.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE rma_requests
        ADD COLUMN IF NOT EXISTS raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE timesheets
        ADD COLUMN IF NOT EXISTS raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE appointments
        ADD COLUMN IF NOT EXISTS raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE customer_subscriptions
        ADD COLUMN IF NOT EXISTS raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE support_cases
        ADD COLUMN IF NOT EXISTS raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE tickets
        ADD COLUMN IF NOT EXISTS raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb;
END
$erp$;
