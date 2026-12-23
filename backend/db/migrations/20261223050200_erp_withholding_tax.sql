-- Migration: 20261223050200_erp_withholding_tax.sql
--
-- Tax deducted at source. A company enters its own withholding types (a rate
-- and the smallest amount it applies to); a supplier or customer may carry the
-- one normally used. A payment then keeps amount as what it settles and
-- withholding_amount as the part that did not move as cash: held back from a
-- supplier and owed to the tax authority, or held back by a customer and
-- recoverable from it. The certificate number and date are the company's own on
-- a supplier payment, and the customer's on a receipt.
--
-- What is owed is declared on a tax_reports row of type 'withholding' and paid
-- like any other return.
--
-- No type and no rate is seeded. Every company with a sales tax posting account
-- gets accounts 2220 and 1260 where it has none of those codes, mapped to the
-- two new posting symbols; a company that made such an account for something
-- else picks its own in Settings, Finance, Default accounts.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves the new one to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS withholding_types (
    id text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    applies_to text NOT NULL,
    rate numeric(9,4) NOT NULL,
    minimum_amount numeric(19,4) DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    raw_payload jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    deleted_at timestamptz,
    created_by_id text,
    created_by text,
    version bigint DEFAULT 1 NOT NULL,
    CONSTRAINT withholding_types_code_check CHECK (btrim(code) <> ''),
    CONSTRAINT withholding_types_name_check CHECK (btrim(name) <> ''),
    CONSTRAINT withholding_types_applies_to_check CHECK (applies_to IN ('supplier', 'customer')),
    CONSTRAINT withholding_types_rate_check CHECK (rate > 0 AND rate < 100),
    CONSTRAINT withholding_types_minimum_check CHECK (minimum_amount >= 0),
    CONSTRAINT withholding_types_tenant_company_id_scope_key UNIQUE (tenant_id, company_id, id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS withholding_types_code_key
    ON withholding_types (tenant_id, company_id, lower(btrim(code))) WHERE deleted_at IS NULL;

ALTER TABLE withholding_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE withholding_types FORCE ROW LEVEL SECURITY;
DO $erp$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'withholding_types' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON withholding_types
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;
END
$erp$;

DO $erp$
DECLARE
    party text;
BEGIN
    FOREACH party IN ARRAY ARRAY['vendors', 'customers'] LOOP
        EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS withholding_type_id text', party);
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', party, party || '_withholding_type_fkey');
        EXECUTE format(
            'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (tenant_id, company_id, withholding_type_id) '
            'REFERENCES withholding_types (tenant_id, company_id, id) ON DELETE SET NULL (withholding_type_id)',
            party, party || '_withholding_type_fkey');
        EXECUTE format(
            'CREATE INDEX IF NOT EXISTS %I ON %I (withholding_type_id) WHERE withholding_type_id IS NOT NULL',
            party || '_withholding_type_id_idx', party);
    END LOOP;

    ALTER TABLE payments ADD COLUMN IF NOT EXISTS withholding_type_id text;
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS withholding_rate numeric(9,4);
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS withholding_base numeric(19,4);
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS withholding_amount numeric(19,4) DEFAULT 0 NOT NULL;
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS withholding_certificate_number text;
    ALTER TABLE payments ADD COLUMN IF NOT EXISTS withholding_certificate_date date;
    ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_withholding_check;
    ALTER TABLE payments ADD CONSTRAINT payments_withholding_check CHECK (
        withholding_amount = 0
        OR (withholding_amount > 0 AND withholding_amount < amount AND withholding_type_id IS NOT NULL
            AND withholding_base >= withholding_amount AND withholding_base <= amount
            AND payment_type IN ('receipt', 'disbursement'))
    );
    ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_withholding_type_fkey;
    ALTER TABLE payments ADD CONSTRAINT payments_withholding_type_fkey
        FOREIGN KEY (tenant_id, company_id, withholding_type_id) REFERENCES withholding_types (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS payments_withholding_idx
        ON payments (tenant_id, company_id, paid_at) WHERE withholding_amount > 0;
    CREATE INDEX IF NOT EXISTS payments_withholding_type_id_idx
        ON payments (withholding_type_id) WHERE withholding_type_id IS NOT NULL;

    ALTER TABLE tax_reports DROP CONSTRAINT IF EXISTS chk_tax_reports_type;
    ALTER TABLE tax_reports ADD CONSTRAINT chk_tax_reports_type
        CHECK (report_type IN ('vat_return', 'sales_tax', 'withholding'));
END
$erp$;

-- Migrations run as an owner that bypasses row-level security.
DO $erp$
BEGIN
    INSERT INTO chart_of_accounts (
        id, tenant_id, company_id, account_code, account_name, account_type,
        account_subtype, is_system_account, is_active, description
    )
    SELECT gen_random_uuid()::text, p.tenant_id, p.company_id, a.code,
           CASE WHEN l.account_name LIKE '% - %' THEN a.name_ar || ' - ' || a.name ELSE a.name END,
           a.kind, a.symbol, true, true, 'Standard ' || a.kind || ' account'
    FROM (VALUES
        ('2220', 'withholding_tax_payable', 'liability', 'Withholding Tax Payable', 'ضريبة الخصم والتحصيل المستحقة'),
        ('1260', 'withholding_tax_receivable', 'asset', 'Withholding Tax Receivable', 'ضرائب خصم وتحصيل مدينة')
    ) AS a (code, symbol, kind, name, name_ar)
    CROSS JOIN posting_accounts p
    JOIN chart_of_accounts l
      ON l.tenant_id = p.tenant_id AND l.company_id = p.company_id AND l.id = p.account_id
    WHERE p.symbol = 'sales_tax_payable'
      AND NOT EXISTS (
          SELECT 1 FROM chart_of_accounts c
          WHERE c.tenant_id = p.tenant_id AND c.company_id = p.company_id
            AND c.account_code = a.code AND c.deleted_at IS NULL);

    INSERT INTO posting_accounts (tenant_id, company_id, symbol, account_id)
    SELECT c.tenant_id, c.company_id, c.account_subtype, c.id
    FROM chart_of_accounts c
    JOIN posting_accounts p
      ON p.tenant_id = c.tenant_id AND p.company_id = c.company_id AND p.symbol = 'sales_tax_payable'
    WHERE c.deleted_at IS NULL
      AND (c.account_code, c.account_type, c.account_subtype) IN (
          ('2220', 'liability', 'withholding_tax_payable'),
          ('1260', 'asset', 'withholding_tax_receivable'))
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
END
$erp$;
