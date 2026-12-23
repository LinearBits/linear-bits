-- Migration: 20261223150500_erp_company_mail_accounts.sql
--
-- A company that sends more than receipts and invoices sends from its own
-- address. company_mail_accounts is the mail server it sends through instead
-- of the installation's shared address: a row is kept only after a test mail
-- went out through it. The password is sealed with the application key.
--
-- outbound_emails.unsubscribe_url: the address that stops mail like this one.
-- A mail that carries it goes to many people and never leaves from the shared
-- address.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS company_mail_accounts (
    id               text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id        uuid NOT NULL,
    company_id       text NOT NULL,
    host             text NOT NULL,
    port             integer NOT NULL,
    username         text NOT NULL DEFAULT '',
    password_sealed  text NOT NULL DEFAULT '',
    from_address     text NOT NULL,
    -- How many mails of a campaign it may send in 24 hours.
    campaign_per_day integer NOT NULL DEFAULT 400,
    checked_at       timestamptz NOT NULL DEFAULT now(),
    problem          text NOT NULL DEFAULT '',
    problem_at       timestamptz,
    saved_by_id      text,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT company_mail_accounts_one UNIQUE (tenant_id, company_id),
    CONSTRAINT company_mail_accounts_port_check CHECK (port BETWEEN 1 AND 65535),
    CONSTRAINT company_mail_accounts_per_day_check CHECK (campaign_per_day BETWEEN 1 AND 100000),
    CONSTRAINT company_mail_accounts_company_fkey FOREIGN KEY (tenant_id, company_id)
        REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE company_mail_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_mail_accounts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON company_mail_accounts;
CREATE POLICY tenant_isolation ON company_mail_accounts
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

DO $$
BEGIN
    IF to_regclass('outbound_emails') IS NOT NULL THEN
        ALTER TABLE outbound_emails ADD COLUMN IF NOT EXISTS unsubscribe_url text NOT NULL DEFAULT '';
    END IF;
END $$;
