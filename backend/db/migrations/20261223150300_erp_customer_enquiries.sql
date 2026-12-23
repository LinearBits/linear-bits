-- Migration: 20261223150300_erp_customer_enquiries.sql
--
-- Someone who asks about prices is not a customer yet. customer_enquiries
-- keeps who asked, for what, what it may be worth, who answers and what they
-- do next, until the enquiry is won or lost. One that goes further points at
-- the customer and the quotation made from it.
--
-- customer_interactions.followed_up_at: when somebody did the follow-up a
-- call or a visit asked for, so it leaves the list of what is due.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS customer_enquiries (
    id                text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id         uuid NOT NULL,
    company_id        text NOT NULL,
    title             text NOT NULL,
    person_name       text NOT NULL DEFAULT '',
    organisation      text NOT NULL DEFAULT '',
    email             text NOT NULL DEFAULT '',
    phone             text NOT NULL DEFAULT '',
    source            text NOT NULL DEFAULT 'other',
    status            text NOT NULL DEFAULT 'new',
    expected_value    numeric(18,4),
    owner_id          text,
    next_step         text NOT NULL DEFAULT '',
    next_step_on      date,
    notes             text NOT NULL DEFAULT '',
    lost_reason       text NOT NULL DEFAULT '',
    closed_at         timestamptz,
    customer_id       text,
    quotation_id      text,
    quotation_number  text NOT NULL DEFAULT '',
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    deleted_at        timestamptz,
    created_by_id     text,
    created_by        text,
    is_sample         boolean NOT NULL DEFAULT false,
    version           integer NOT NULL DEFAULT 1,
    archived          boolean NOT NULL DEFAULT false,
    archived_at       timestamptz,
    archived_by_id    text,
    archive_reason    text,
    CONSTRAINT customer_enquiries_title_check CHECK (btrim(title) <> ''),
    CONSTRAINT customer_enquiries_status_check CHECK (status IN ('new', 'contacted', 'quoted', 'won', 'lost')),
    CONSTRAINT customer_enquiries_value_check CHECK (expected_value IS NULL OR expected_value >= 0),
    CONSTRAINT customer_enquiries_lost_check CHECK (status <> 'lost' OR btrim(lost_reason) <> ''),
    CONSTRAINT customer_enquiries_customer_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES customers (tenant_id, company_id, id) ON DELETE SET NULL (customer_id)
);

CREATE INDEX IF NOT EXISTS customer_enquiries_list_idx ON customer_enquiries (tenant_id, company_id, status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS customer_enquiries_customer_idx ON customer_enquiries (tenant_id, company_id, customer_id);
CREATE INDEX IF NOT EXISTS customer_enquiries_next_step_idx ON customer_enquiries (tenant_id, company_id, next_step_on) WHERE deleted_at IS NULL AND next_step_on IS NOT NULL AND status NOT IN ('won', 'lost');

ALTER TABLE customer_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_enquiries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON customer_enquiries;
CREATE POLICY tenant_isolation ON customer_enquiries
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

DO $$
BEGIN
    IF to_regclass('customer_interactions') IS NOT NULL THEN
        ALTER TABLE customer_interactions ADD COLUMN IF NOT EXISTS followed_up_at timestamptz;
        ALTER TABLE customer_interactions ADD COLUMN IF NOT EXISTS followed_up_by text;
    END IF;
END $$;
