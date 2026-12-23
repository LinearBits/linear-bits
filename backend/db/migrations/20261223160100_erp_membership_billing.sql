-- Migration: 20261223160100_erp_membership_billing.sql
--
-- Memberships that are sold: a tier says what it costs and how many months
-- that pays for, and each time it is sold or renewed is one membership_periods
-- row.
--
-- membership_tiers.price is before tax, in the company currency. period_months
-- is how long one payment lasts; a tier without it has no end date and is not
-- sold. product_id is the product the invoice line sells, for its tax and its
-- income account.
--
-- membership_periods is one paid period of a member. It is written when the
-- membership is sold and started (started_at) when its invoice is issued: only
-- then does the member's end date move. prior_* is the member as it was just
-- before, so voiding or crediting the invoice (reversed_at, reversed_ref) puts
-- back exactly that. credited is what credit notes gave back of the price so
-- far: the period ends early only once all of it was. request_key is the caller's own key for the sale: asking
-- twice sells once. invoice_id is named without a foreign key, as an invoice
-- belongs to finance and a draft one may be deleted.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE membership_tiers ADD COLUMN IF NOT EXISTS price numeric(18,4);
    ALTER TABLE membership_tiers ADD COLUMN IF NOT EXISTS period_months integer;
    ALTER TABLE membership_tiers ADD COLUMN IF NOT EXISTS product_id text;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'membership_tiers_price_check') THEN
        ALTER TABLE membership_tiers ADD CONSTRAINT membership_tiers_price_check
            CHECK (price IS NULL OR (price >= 0 AND (price = 0 OR period_months IS NOT NULL)));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'membership_tiers_period_check') THEN
        ALTER TABLE membership_tiers ADD CONSTRAINT membership_tiers_period_check
            CHECK (period_months IS NULL OR period_months BETWEEN 1 AND 120);
    END IF;
    CREATE UNIQUE INDEX IF NOT EXISTS members_owner_scope_uidx ON members (tenant_id, company_id, id);
END
$erp$;

CREATE TABLE IF NOT EXISTS membership_periods (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    member_id text NOT NULL,
    membership_tier_id text NOT NULL,
    months integer NOT NULL,
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    price numeric(18,4) DEFAULT 0 NOT NULL,
    credited numeric(18,4) DEFAULT 0 NOT NULL,
    invoice_id text,
    request_key text,
    prior_status text NOT NULL,
    prior_tier_id text,
    prior_expires_at timestamptz,
    started_at timestamptz,
    reversed_at timestamptz,
    reversed_ref text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT membership_periods_months_check CHECK (months BETWEEN 1 AND 120),
    CONSTRAINT membership_periods_days_check CHECK (ends_on >= starts_on),
    CONSTRAINT membership_periods_price_check CHECK (price >= 0 AND credited >= 0),
    CONSTRAINT membership_periods_reversed_check CHECK (reversed_at IS NULL OR started_at IS NOT NULL),
    CONSTRAINT membership_periods_request_key UNIQUE (tenant_id, company_id, request_key),
    CONSTRAINT membership_periods_member_scope_fkey FOREIGN KEY (tenant_id, company_id, member_id)
        REFERENCES members (tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT membership_periods_tier_scope_fkey FOREIGN KEY (tenant_id, company_id, membership_tier_id)
        REFERENCES membership_tiers (tenant_id, company_id, id) DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS membership_periods_member_idx
    ON membership_periods (tenant_id, company_id, member_id, starts_on);
CREATE INDEX IF NOT EXISTS membership_periods_tier_idx
    ON membership_periods (tenant_id, company_id, membership_tier_id);
CREATE INDEX IF NOT EXISTS membership_periods_invoice_idx
    ON membership_periods (tenant_id, company_id, invoice_id) WHERE invoice_id IS NOT NULL;

ALTER TABLE membership_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE membership_periods FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON membership_periods;
CREATE POLICY tenant_isolation ON membership_periods
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
