-- Migration: 20261222850100_erp_tax_rate_history.sql
--
-- The sales tax a company charged in the past. Each row is the rules of its
-- default tax zone from in_force_from until the company's next row, so the
-- newest row is what it charges now. A till without a connection keeps taxing
-- at the rates it last read: the sale it sends later is checked against the
-- rates that were in force when it was rung up.
--
-- A trigger writes the rows, so a change counts whoever makes it: the Taxes
-- screen, another default zone, an import, or the release before this one
-- while it still runs. A change that leaves the rates as they were adds none,
-- and the steps of one transaction leave one row.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS tax_rate_history (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    in_force_from timestamptz NOT NULL,
    rules jsonb NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT tax_rate_history_company_from_key UNIQUE (tenant_id, company_id, in_force_from),
    CONSTRAINT tax_rate_history_rules_check CHECK (jsonb_typeof(rules) = 'array'),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE tax_rate_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_rate_history FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'tax_rate_history' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON tax_rate_history
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

-- The rules the tax engine applies: the active ones of the company's default
-- zone. NULL when the company has no default zone and so taxes nothing.
CREATE OR REPLACE FUNCTION public.company_tax_rules(owner_tenant uuid, owner_company text) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'pg_temp'
    AS $$
    SELECT (
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'id', r.id, 'name', COALESCE(r.name, ''), 'code', COALESCE(r.code, ''), 'rate', COALESCE(r.rate, 0),
                'type', COALESCE(r.type, ''), 'priority', COALESCE(r.priority, 0), 'is_compound', r.is_compound,
                'product_category', COALESCE(r.product_category, '')
            ) ORDER BY COALESCE(r.priority, 0), r.id), '[]'::jsonb)
        FROM tax_rules r
        WHERE r.tenant_id = owner_tenant AND r.company_id = owner_company AND r.tax_zone_id = z.id
          AND r.is_active AND NOT r.archived AND r.deleted_at IS NULL
    )
    FROM tax_zones z
    WHERE z.tenant_id = owner_tenant AND z.company_id = owner_company AND z.is_default
      AND NOT COALESCE(z.archived, false) AND NOT COALESCE(z.voided, false) AND z.status = 'active'
    ORDER BY z.created_at, z.id
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.record_tax_rates() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public', 'kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'pg_temp'
    AS $$
DECLARE
    changed record := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    charged jsonb := company_tax_rules(changed.tenant_id, changed.company_id);
BEGIN
    IF charged IS NULL OR charged IS NOT DISTINCT FROM (
        SELECT h.rules FROM tax_rate_history h
        WHERE h.tenant_id = changed.tenant_id AND h.company_id = changed.company_id
        ORDER BY h.in_force_from DESC LIMIT 1
    ) THEN
        RETURN NULL;
    END IF;
    INSERT INTO tax_rate_history (tenant_id, company_id, in_force_from, rules)
    VALUES (changed.tenant_id, changed.company_id, now(), charged)
    ON CONFLICT ON CONSTRAINT tax_rate_history_company_from_key DO UPDATE SET rules = EXCLUDED.rules, updated_at = now();
    RETURN NULL;
END
$$;

DO $erp$
BEGIN
    DROP TRIGGER IF EXISTS tax_rules_record_rates ON tax_rules;
    CREATE TRIGGER tax_rules_record_rates AFTER INSERT OR UPDATE OR DELETE ON tax_rules
        FOR EACH ROW EXECUTE FUNCTION public.record_tax_rates();
    DROP TRIGGER IF EXISTS tax_zones_record_rates ON tax_zones;
    CREATE TRIGGER tax_zones_record_rates AFTER INSERT OR UPDATE ON tax_zones
        FOR EACH ROW EXECUTE FUNCTION public.record_tax_rates();

    -- What each company charges now, since its rates were last edited.
    -- Migrations run as an owner that bypasses row-level security.
    INSERT INTO tax_rate_history (tenant_id, company_id, in_force_from, rules)
    SELECT edited.tenant_id, edited.company_id, edited.last_edit, company_tax_rules(edited.tenant_id, edited.company_id)
    FROM (
        SELECT z.tenant_id, z.company_id, COALESCE(GREATEST(MAX(z.updated_at), MAX(r.updated_at)), now()) AS last_edit
        FROM tax_zones z
        LEFT JOIN tax_rules r ON r.tenant_id = z.tenant_id AND r.company_id = z.company_id
        GROUP BY z.tenant_id, z.company_id
    ) edited
    WHERE company_tax_rules(edited.tenant_id, edited.company_id) IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM tax_rate_history h WHERE h.tenant_id = edited.tenant_id AND h.company_id = edited.company_id
      );
END
$erp$;
