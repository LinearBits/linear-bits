-- Migration: 20261223150600_erp_customer_campaigns.sql
--
-- One mail to the customers of a segment. customer_campaigns is the mail and
-- how far it got; customer_campaign_people is who it goes to, once each, and
-- what became of theirs. unsubscribe_hash is the digest of the secret in that
-- person's own mail, which stops marketing mail without signing in.
--
-- customer_consents.source gains 'email': an answer given by that link.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS customer_campaigns (
    id               text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id        uuid NOT NULL,
    company_id       text NOT NULL,
    name             text NOT NULL,
    segment_id       text,
    subject          text NOT NULL DEFAULT '',
    message          text NOT NULL DEFAULT '',
    button_label     text NOT NULL DEFAULT '',
    button_url       text NOT NULL DEFAULT '',
    status           text NOT NULL DEFAULT 'draft',
    waiting_for      text NOT NULL DEFAULT '',
    people_count     integer NOT NULL DEFAULT 0,
    sent_count       integer NOT NULL DEFAULT 0,
    started_at       timestamptz,
    started_by_id    text,
    finished_at      timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    deleted_at       timestamptz,
    created_by_id    text,
    created_by       text,
    is_sample        boolean NOT NULL DEFAULT false,
    version          integer NOT NULL DEFAULT 1,
    CONSTRAINT customer_campaigns_name_check CHECK (btrim(name) <> ''),
    CONSTRAINT customer_campaigns_status_check CHECK (status IN ('draft', 'sending', 'sent', 'stopped')),
    CONSTRAINT customer_campaigns_started_check CHECK (status = 'draft' OR started_at IS NOT NULL),
    CONSTRAINT customer_campaigns_company_id_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT customer_campaigns_segment_fkey FOREIGN KEY (tenant_id, company_id, segment_id) REFERENCES customer_segments (tenant_id, company_id, id) ON DELETE SET NULL (segment_id)
);

CREATE INDEX IF NOT EXISTS customer_campaigns_list_idx ON customer_campaigns (tenant_id, company_id, status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS customer_campaigns_segment_idx ON customer_campaigns (tenant_id, company_id, segment_id);
CREATE INDEX IF NOT EXISTS customer_campaigns_sending_idx ON customer_campaigns (started_at) WHERE status = 'sending' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS customer_campaign_people (
    id                text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id         uuid NOT NULL,
    company_id        text NOT NULL,
    campaign_id       text NOT NULL,
    customer_id       text NOT NULL,
    status            text NOT NULL DEFAULT 'waiting',
    reason            text NOT NULL DEFAULT '',
    unsubscribe_hash  text,
    queued_at         timestamptz,
    settled_at        timestamptz,
    unsubscribed_at   timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_campaign_people_once UNIQUE (tenant_id, company_id, campaign_id, customer_id),
    CONSTRAINT customer_campaign_people_status_check CHECK (status IN ('waiting', 'queued', 'sent', 'failed', 'skipped')),
    CONSTRAINT customer_campaign_people_campaign_fkey FOREIGN KEY (tenant_id, company_id, campaign_id) REFERENCES customer_campaigns (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT customer_campaign_people_customer_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES customers (tenant_id, company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS customer_campaign_people_customer_idx ON customer_campaign_people (tenant_id, company_id, customer_id);
CREATE INDEX IF NOT EXISTS customer_campaign_people_status_idx ON customer_campaign_people (tenant_id, company_id, campaign_id, status);
CREATE INDEX IF NOT EXISTS customer_campaign_people_queued_idx ON customer_campaign_people (tenant_id, company_id, queued_at) WHERE queued_at IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS customer_campaign_people_unsubscribe_idx ON customer_campaign_people (unsubscribe_hash) WHERE unsubscribe_hash IS NOT NULL;

DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['customer_campaigns', 'customer_campaign_people'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
        EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
    END LOOP;
    IF to_regclass('customer_consents') IS NOT NULL THEN
        ALTER TABLE customer_consents DROP CONSTRAINT IF EXISTS customer_consents_source_check;
        ALTER TABLE customer_consents ADD CONSTRAINT customer_consents_source_check
            CHECK (source IN ('in_person', 'paper', 'phone', 'message', 'website', 'email', 'not_stated'));
    END IF;
END $$;
