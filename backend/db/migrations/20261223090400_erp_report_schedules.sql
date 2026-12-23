-- Migration: 20261223090400_erp_report_schedules.sql
--
-- Reports a company sends by email on a schedule it sets up itself.
--
-- report_schedules is one report, how often it goes, at what time in which time
-- zone, the days it covers and who gets it. It runs with the access of the
-- person who saved it last (runs_as_id), checked again at every run, so nobody
-- can widen what a report shows by editing somebody else's schedule.
-- next_run_at is the next time it is due and is empty while it is paused.
-- claimed_until keeps two workers off one run; attempts counts the tries of the
-- run that is due.
--
-- report_schedule_runs is one row per time a report was made. run_key names the
-- occasion: the moment it was due, or the request of a person who pressed Send
-- now. The unique key is what makes a rerun send nothing twice. What became of
-- each email is in outbound_emails (entity_type ReportScheduleRun).
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS report_schedules (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    report_type text NOT NULL,
    period text NOT NULL,
    frequency text NOT NULL,
    weekday smallint,
    month_day smallint,
    send_time text NOT NULL,
    time_zone text NOT NULL,
    recipients text[] NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    runs_as_id text NOT NULL,
    next_run_at timestamptz,
    claimed_until timestamptz,
    attempts integer DEFAULT 0 NOT NULL,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT report_schedules_tenant_key UNIQUE (tenant_id, id),
    CONSTRAINT report_schedules_period_check CHECK (
        period IN ('today', 'yesterday', 'last_7_days', 'this_month', 'last_month', 'this_year')),
    CONSTRAINT report_schedules_frequency_check CHECK (
        (frequency = 'daily' AND weekday IS NULL AND month_day IS NULL)
        OR (frequency = 'weekly' AND weekday BETWEEN 0 AND 6 AND month_day IS NULL)
        OR (frequency = 'monthly' AND month_day BETWEEN 1 AND 31 AND weekday IS NULL)),
    CONSTRAINT report_schedules_time_check CHECK (send_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    CONSTRAINT report_schedules_recipients_check CHECK (cardinality(recipients) BETWEEN 1 AND 10),
    CONSTRAINT report_schedules_next_check CHECK (is_active = (next_run_at IS NOT NULL)),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS report_schedules_company_idx ON report_schedules (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS report_schedules_due_idx ON report_schedules (next_run_at) WHERE is_active;

CREATE TABLE IF NOT EXISTS report_schedule_runs (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    schedule_id text NOT NULL,
    run_key text NOT NULL,
    due_at timestamptz NOT NULL,
    date_from date,
    date_to date,
    failed boolean DEFAULT false NOT NULL,
    error text DEFAULT '' NOT NULL,
    requested_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT report_schedule_runs_once_key UNIQUE (tenant_id, schedule_id, run_key),
    CONSTRAINT report_schedule_runs_schedule_fkey FOREIGN KEY (tenant_id, schedule_id)
        REFERENCES report_schedules (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS report_schedule_runs_company_idx ON report_schedule_runs (tenant_id, company_id);
CREATE INDEX IF NOT EXISTS report_schedule_runs_latest_idx ON report_schedule_runs (tenant_id, schedule_id, created_at DESC);

ALTER TABLE report_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_schedules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON report_schedules;
CREATE POLICY tenant_isolation ON report_schedules
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE report_schedule_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_schedule_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON report_schedule_runs;
CREATE POLICY tenant_isolation ON report_schedule_runs
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
