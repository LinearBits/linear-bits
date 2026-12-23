-- Migration: 20261223090100_erp_outbound_emails.sql
--
-- The ERP's queue of email to people outside the workspace: a reply to a
-- customer's ticket, a booking confirmation or reminder, a scheduled report.
--
-- A row is written in the transaction of the record it is about, so an email
-- never leaves for a change that was rolled back, and one worker sends it.
-- dedupe_key names the event ("ticket_reply:<comment id>"), so the same event
-- queues one email however often it is handled. The worker claims a row
-- (status sending, claimed_at) before it calls the mail provider and settles it
-- after; every attempt carries the same idempotency key (id and round), so an
-- attempt whose answer was lost is not delivered twice. round goes up when a
-- failed mail is sent again on request.
--
-- send_at is when it may leave: now, a retry, or the time of a reminder.
-- expires_at is when it is too late to be useful. Rows are deleted by the
-- retention job 90 days after they settle.
--
-- The table is written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS outbound_emails (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    dedupe_key text NOT NULL,
    kind text NOT NULL,
    entity_type text DEFAULT '' NOT NULL,
    entity_id text DEFAULT '' NOT NULL,
    recipient text NOT NULL,
    from_name text DEFAULT '' NOT NULL,
    reply_to text DEFAULT '' NOT NULL,
    subject text NOT NULL,
    html_body text DEFAULT '' NOT NULL,
    text_body text DEFAULT '' NOT NULL,
    attachments jsonb DEFAULT '[]'::jsonb NOT NULL,
    status text DEFAULT 'queued' NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    round integer DEFAULT 0 NOT NULL,
    send_at timestamptz DEFAULT now() NOT NULL,
    expires_at timestamptz NOT NULL,
    claimed_at timestamptz,
    sent_at timestamptz,
    error text DEFAULT '' NOT NULL,
    provider_message_id text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT outbound_emails_status_check CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'cancelled')),
    CONSTRAINT outbound_emails_sent_check CHECK ((status = 'sent') = (sent_at IS NOT NULL)),
    CONSTRAINT outbound_emails_claim_check CHECK (status <> 'sending' OR claimed_at IS NOT NULL),
    CONSTRAINT outbound_emails_dedupe_key UNIQUE (tenant_id, company_id, dedupe_key),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS outbound_emails_due_idx ON outbound_emails (send_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS outbound_emails_sending_idx ON outbound_emails (claimed_at) WHERE status = 'sending';
CREATE INDEX IF NOT EXISTS outbound_emails_record_idx
    ON outbound_emails (tenant_id, company_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS outbound_emails_settled_idx
    ON outbound_emails (updated_at) WHERE status IN ('sent', 'failed', 'cancelled');

ALTER TABLE outbound_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbound_emails FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON outbound_emails;
CREATE POLICY tenant_isolation ON outbound_emails
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
