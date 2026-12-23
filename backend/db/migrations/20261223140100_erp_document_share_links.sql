-- Migration: 20261223140100_erp_document_share_links.sql
--
-- Links that show one quotation, sales order, invoice, credit note or customer
-- statement to somebody without an account.
--
-- document_share_links holds one row per link. Only the SHA-256 of the link's
-- token is kept, so nobody can read a working link out of the database.
-- entity_id is the document, or the customer of a statement, whose period is
-- period_from..period_to. sent_to is who it was emailed to, empty for a link
-- that was copied. A quotation can be answered through a link once: decision,
-- decided_at, decided_name and decided_ip are who accepted or declined it, when
-- and from which address.
--
-- document_share_opens says when a link was opened and from what, one row per
-- address and browser.
--
-- Links are off until the company switches them on (the sales setting
-- share_links_enabled), so nothing changes for a company that does not.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS document_share_links (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    document text NOT NULL,
    entity_id text NOT NULL,
    customer_id text,
    period_from date,
    period_to date,
    token_hash text NOT NULL,
    sent_to text DEFAULT '' NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    revoked_by_id text,
    decision text,
    decided_at timestamptz,
    decided_name text,
    decided_ip text,
    decision_note text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT document_share_links_token_key UNIQUE (token_hash),
    CONSTRAINT document_share_links_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT document_share_links_token_check CHECK (length(token_hash) = 64),
    CONSTRAINT document_share_links_document_check CHECK (document IN ('quotation', 'sales_order', 'invoice', 'statement')),
    CONSTRAINT document_share_links_period_check CHECK (
        (document = 'statement') = (period_from IS NOT NULL AND period_to IS NOT NULL) AND (period_from IS NULL OR period_from <= period_to)),
    CONSTRAINT document_share_links_decision_check CHECK (
        decision IS NULL OR (document = 'quotation' AND decision IN ('accepted', 'declined')
            AND decided_at IS NOT NULL AND decided_name IS NOT NULL)),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS document_share_links_entity_idx
    ON document_share_links (tenant_id, company_id, document, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS document_share_links_customer_idx
    ON document_share_links (tenant_id, company_id, customer_id);
CREATE UNIQUE INDEX IF NOT EXISTS document_share_links_decided_once_uidx
    ON document_share_links (tenant_id, company_id, entity_id) WHERE decision IS NOT NULL;

ALTER TABLE document_share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_share_links FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON document_share_links;
CREATE POLICY tenant_isolation ON document_share_links
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

CREATE TABLE IF NOT EXISTS document_share_opens (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    link_id text NOT NULL,
    ip_address text,
    device text,
    times integer DEFAULT 1 NOT NULL,
    first_opened_at timestamptz DEFAULT now() NOT NULL,
    last_opened_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT document_share_opens_link_fkey FOREIGN KEY (tenant_id, company_id, link_id)
        REFERENCES document_share_links (tenant_id, company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS document_share_opens_link_idx
    ON document_share_opens (tenant_id, company_id, link_id);

ALTER TABLE document_share_opens ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_share_opens FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON document_share_opens;
CREATE POLICY tenant_isolation ON document_share_opens
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
