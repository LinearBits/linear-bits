-- Migration: 20261222210200_erp_job_runs.sql
--
-- What each daily background job last did. Subscription renewals, revenue
-- recognition, recurring journals, till reconciliation and depreciation ran only
-- at a fixed time of night, so a server that was off then never ran them, and a
-- failed run was forgotten. A run is now recorded per scheduled time: a server
-- that starts later sees the run is missing and does it, and a failed one is
-- tried again.
--
-- The rows belong to the server, not to a workspace, so there is no tenant_id.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS job_runs (
    job_key       text NOT NULL,
    scheduled_for timestamptz NOT NULL,
    started_at    timestamptz NOT NULL,
    finished_at   timestamptz,
    status        text NOT NULL,
    started_by    text NOT NULL,
    attempts      integer NOT NULL DEFAULT 1,
    error         text,
    PRIMARY KEY (job_key, scheduled_for),
    CONSTRAINT job_runs_status_check CHECK (status IN ('running', 'ok', 'failed', 'interrupted')),
    CONSTRAINT job_runs_started_by_check CHECK (started_by IN ('schedule', 'catch_up', 'retry', 'manual'))
);

CREATE INDEX IF NOT EXISTS job_runs_job_started_idx ON job_runs (job_key, started_at DESC);
