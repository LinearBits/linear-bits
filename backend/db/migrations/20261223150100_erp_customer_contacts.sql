-- Migration: 20261223150100_erp_customer_contacts.sql
--
-- A business customer is several people: who orders, who signs, who pays. The
-- customer record held one email address and one telephone number, so invoices
-- went to whoever was written there.
--
-- customer_contacts: the people to speak to at a customer. gets_invoices marks
-- those who are sent the customer's invoices, statements and payment
-- reminders; with nobody marked they go to the customer's own address.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS customer_contacts (
    id              text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    company_id      text NOT NULL,
    customer_id     text NOT NULL,
    name            text NOT NULL,
    role            text NOT NULL DEFAULT '',
    email           text NOT NULL DEFAULT '',
    phone           text NOT NULL DEFAULT '',
    gets_invoices   boolean NOT NULL DEFAULT false,
    created_by_id   text,
    updated_by_id   text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_contacts_name_check CHECK (btrim(name) <> ''),
    CONSTRAINT customer_contacts_invoices_check CHECK (NOT gets_invoices OR btrim(email) <> ''),
    CONSTRAINT customer_contacts_customer_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES customers (tenant_id, company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS customer_contacts_customer_idx ON customer_contacts (tenant_id, company_id, customer_id, created_at);

ALTER TABLE customer_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_contacts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON customer_contacts;
CREATE POLICY tenant_isolation ON customer_contacts
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
