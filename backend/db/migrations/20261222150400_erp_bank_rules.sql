-- Migration: 20261222150400_erp_bank_rules.sql
--
-- A bank rule says which account a statement line is posted to when its text
-- contains match_text: "monthly fee" goes to bank charges. A rule only
-- suggests; a person posts the lines from the bank reconciliation page.
-- account_id limits a rule to one bank account, direction to money in or out.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS bank_rules (
    id text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    name text NOT NULL,
    account_id text,
    match_text text NOT NULL,
    direction text DEFAULT 'any' NOT NULL,
    target_account_id text NOT NULL,
    note text DEFAULT '' NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    deleted_at timestamptz,
    created_by_id text,
    created_by text,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT bank_rules_direction_check CHECK (direction IN ('any', 'in', 'out')),
    CONSTRAINT bank_rules_match_text_check CHECK (length(btrim(match_text)) >= 3),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT bank_rules_account_fkey FOREIGN KEY (tenant_id, company_id, account_id)
        REFERENCES chart_of_accounts (tenant_id, company_id, id),
    CONSTRAINT bank_rules_target_account_fkey FOREIGN KEY (tenant_id, company_id, target_account_id)
        REFERENCES chart_of_accounts (tenant_id, company_id, id)
);
CREATE INDEX IF NOT EXISTS bank_rules_account_idx
    ON bank_rules (tenant_id, company_id, account_id);
CREATE INDEX IF NOT EXISTS bank_rules_target_account_idx
    ON bank_rules (tenant_id, company_id, target_account_id);

ALTER TABLE bank_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_rules FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'bank_rules' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON bank_rules
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;
