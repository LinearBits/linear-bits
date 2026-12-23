-- Migration: 20261223170200_erp_access_review.sql
--
-- One person could hold both halves of a job that two people should share (add a
-- supplier and pay it), and nothing said so; and nobody could show that who has
-- access had been looked at.
--
-- permission_pairs: what a company says about two permissions one person should
-- not hold together. The list it starts from is in the code; a row switches one
-- of those off or adds a pair of the company's own.
--
-- access_reviews: a look at who has access, signed off. people holds what was
-- looked at: account ids with their roles, branches and last sign-in. Names are
-- read from the accounts, so they go when an account is erased.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS permission_pairs (
    id                 text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id          uuid NOT NULL,
    company_id         text NOT NULL,
    first_permission   text NOT NULL,
    second_permission  text NOT NULL,
    mode               text NOT NULL DEFAULT 'warn',
    reason             text NOT NULL DEFAULT '',
    updated_by_id      text,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT permission_pairs_mode_check CHECK (mode IN ('warn', 'off')),
    CONSTRAINT permission_pairs_order_check CHECK (first_permission < second_permission),
    CONSTRAINT permission_pairs_company_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS permission_pairs_company_key
    ON permission_pairs (tenant_id, company_id, first_permission, second_permission);

ALTER TABLE permission_pairs ENABLE ROW LEVEL SECURITY;
ALTER TABLE permission_pairs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON permission_pairs;
CREATE POLICY tenant_isolation ON permission_pairs
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

CREATE TABLE IF NOT EXISTS access_reviews (
    id              text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id       uuid NOT NULL,
    company_id      text NOT NULL,
    signed_off_by   text NOT NULL,
    note            text NOT NULL DEFAULT '',
    people_count    integer NOT NULL,
    conflict_count  integer NOT NULL,
    people          jsonb NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT access_reviews_counts_check CHECK (people_count >= 0 AND conflict_count BETWEEN 0 AND people_count),
    CONSTRAINT access_reviews_company_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS access_reviews_company_idx ON access_reviews (tenant_id, company_id, created_at DESC);

ALTER TABLE access_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_reviews FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON access_reviews;
CREATE POLICY tenant_isolation ON access_reviews
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
