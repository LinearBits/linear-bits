-- Migration: 20261223150700_erp_workspace_mail_days.sql
--
-- How many mails each workspace sent from the installation's own address on a
-- day (UTC). Everybody shares that address, so each has a number a day.
-- Mail through a company's own server is not counted.
--
-- Expand only: a new table.

CREATE TABLE IF NOT EXISTS workspace_mail_days (
    tenant_id uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    day       date NOT NULL,
    sent      integer NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, day),
    CONSTRAINT workspace_mail_days_sent_check CHECK (sent >= 0)
);

CREATE INDEX IF NOT EXISTS workspace_mail_days_day_idx ON workspace_mail_days (day);

ALTER TABLE workspace_mail_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_mail_days FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON workspace_mail_days;
CREATE POLICY tenant_isolation ON workspace_mail_days
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
