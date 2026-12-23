-- Migration: 20261223141500_erp_customer_pages.sql
--
-- The page a company's customer opens without an account to see their own
-- invoices, orders, points and tickets.
--
-- customer_pages holds one page per company. link_token names the company to a
-- visitor and opens nothing by itself; is_open is off until the company
-- switches it on, so nothing changes for a company that does not.
--
-- customer_page_visits holds one row per link that was emailed. email is the
-- address on the customer's card it went to: a link and a visit end when that
-- address changes. link_hash is the SHA-256 of the link's token, which works
-- once and until link_expires_at. Opening it starts the visit: session_hash is
-- the SHA-256 of the visit's own token, good until session_expires_at.
-- ended_at is when the customer or the company ended it, mail_error why the link
-- never arrived. created_by_id is who of the staff sent the link, empty when the
-- customer asked for it. Rows are kept for 90 days.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

-- Finds the card an address is on, whatever its letters' case.
DO $erp$
BEGIN
    CREATE INDEX IF NOT EXISTS customers_company_email_lower_idx
        ON customers (tenant_id, company_id, lower(btrim(email)))
        WHERE email IS NOT NULL AND email <> '' AND deleted_at IS NULL;
END
$erp$;

CREATE TABLE IF NOT EXISTS customer_pages (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    link_token text NOT NULL,
    is_open boolean DEFAULT false NOT NULL,
    message text DEFAULT '' NOT NULL,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT customer_pages_link_key UNIQUE (link_token),
    CONSTRAINT customer_pages_company_key UNIQUE (tenant_id, company_id),
    CONSTRAINT customer_pages_link_check CHECK (length(link_token) >= 12),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE customer_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_pages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON customer_pages;
CREATE POLICY tenant_isolation ON customer_pages
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

CREATE TABLE IF NOT EXISTS customer_page_visits (
    id text DEFAULT gen_random_uuid()::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    customer_id text NOT NULL,
    email text NOT NULL,
    link_hash text NOT NULL,
    link_expires_at timestamptz NOT NULL,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    opened_at timestamptz,
    ip_address text,
    device text,
    session_hash text,
    session_expires_at timestamptz,
    ended_at timestamptz,
    mail_error text DEFAULT '' NOT NULL,
    CONSTRAINT customer_page_visits_link_key UNIQUE (link_hash),
    CONSTRAINT customer_page_visits_session_key UNIQUE (session_hash),
    CONSTRAINT customer_page_visits_link_check CHECK (length(link_hash) = 64),
    CONSTRAINT customer_page_visits_session_check CHECK (
        (opened_at IS NULL) = (session_hash IS NULL) AND (session_hash IS NULL) = (session_expires_at IS NULL)
        AND (session_hash IS NULL OR length(session_hash) = 64)),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT customer_page_visits_customer_fkey FOREIGN KEY (tenant_id, company_id, customer_id)
        REFERENCES customers (tenant_id, company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS customer_page_visits_customer_idx
    ON customer_page_visits (tenant_id, company_id, customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_page_visits_created_idx
    ON customer_page_visits (tenant_id, company_id, created_at);

ALTER TABLE customer_page_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_page_visits FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON customer_page_visits;
CREATE POLICY tenant_isolation ON customer_page_visits
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
