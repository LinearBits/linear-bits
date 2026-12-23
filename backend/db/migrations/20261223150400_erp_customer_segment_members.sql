-- Migration: 20261223150400_erp_customer_segment_members.sql
--
-- A segment works out who is in it. customer_segments.rules says what a member
-- bought, when they last bought, their group, city, tags and own fields;
-- customer_segment_members is who that was when the segment was last worked
-- out, with what each of them had bought by then. A segment without rules
-- keeps the figures it has and has no members.
--
-- promotions.customer_segment_ids: a promotion for the members of these
-- segments only. Empty means everybody, as before.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $$
BEGIN
    IF to_regclass('customer_segments') IS NOT NULL THEN
        ALTER TABLE customer_segments ADD COLUMN IF NOT EXISTS rules jsonb NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE customer_segments ADD COLUMN IF NOT EXISTS rules_match text NOT NULL DEFAULT 'all';
        ALTER TABLE customer_segments ADD COLUMN IF NOT EXISTS refreshed_at timestamptz;
        ALTER TABLE customer_segments ADD COLUMN IF NOT EXISTS next_refresh_at timestamptz;
        ALTER TABLE customer_segments ADD COLUMN IF NOT EXISTS refresh_problem text NOT NULL DEFAULT '';
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_segments_rules_check') THEN
            ALTER TABLE customer_segments ADD CONSTRAINT customer_segments_rules_check
                CHECK (jsonb_typeof(rules) = 'array' AND rules_match IN ('all', 'any'));
        END IF;
        CREATE INDEX IF NOT EXISTS customer_segments_refresh_idx ON customer_segments (next_refresh_at)
            WHERE deleted_at IS NULL AND next_refresh_at IS NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS customer_segments_company_id_key ON customer_segments (tenant_id, company_id, id);
    END IF;
    IF to_regclass('promotions') IS NOT NULL THEN
        ALTER TABLE promotions ADD COLUMN IF NOT EXISTS customer_segment_ids jsonb NOT NULL DEFAULT '[]'::jsonb;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS customer_segment_members (
    id                text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id         uuid NOT NULL,
    company_id        text NOT NULL,
    segment_id        text NOT NULL,
    customer_id       text NOT NULL,
    orders            bigint NOT NULL DEFAULT 0,
    spent             numeric(18,4) NOT NULL DEFAULT 0,
    last_purchase_on  date,
    added_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_segment_members_once UNIQUE (tenant_id, company_id, segment_id, customer_id),
    CONSTRAINT customer_segment_members_segment_fkey FOREIGN KEY (tenant_id, company_id, segment_id) REFERENCES customer_segments (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT customer_segment_members_customer_fkey FOREIGN KEY (tenant_id, company_id, customer_id) REFERENCES customers (tenant_id, company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS customer_segment_members_customer_idx ON customer_segment_members (tenant_id, company_id, customer_id);

ALTER TABLE customer_segment_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_segment_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON customer_segment_members;
CREATE POLICY tenant_isolation ON customer_segment_members
    USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
