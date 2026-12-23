-- Migration: 20261223190100_erp_intercompany.sql
--
-- What two companies of one workspace do with each other.
--
-- intercompany_partners says which customer and which supplier of a company is
-- another company of the workspace. intercompany_documents links an invoice or
-- credit note of one company to the bill or supplier credit the other made from
-- it. intercompany_payments records money one company paid for the other
-- (company_id paid, partner_company_id owes it) or paid back, with the journal
-- of each: the payer books it as due from the other, the other as due to it.
--
-- customer_id and supplier_id hold no foreign key: customers and suppliers
-- belong to other suites. Invoices, payments, journals and accounts are
-- finance's own.
--
-- Every company with a sales tax posting account gets accounts 1180 and 2180
-- where it has none of those codes, mapped to the two new posting symbols; a
-- company that made such an account for something else picks its own in
-- Settings, Finance, Default accounts.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout; the reconcile after the run moves them to the finance schema.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS intercompany_partners (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    partner_company_id text NOT NULL,
    customer_id text,
    supplier_id text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT intercompany_partners_other_check CHECK (company_id <> partner_company_id),
    CONSTRAINT intercompany_partners_party_check CHECK (customer_id IS NOT NULL OR supplier_id IS NOT NULL),
    CONSTRAINT intercompany_partners_pair_key UNIQUE (tenant_id, company_id, partner_company_id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT intercompany_partners_partner_fkey FOREIGN KEY (tenant_id, partner_company_id) REFERENCES companies (tenant_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS intercompany_partners_customer_key
    ON intercompany_partners (tenant_id, company_id, customer_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS intercompany_partners_supplier_key
    ON intercompany_partners (tenant_id, company_id, supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intercompany_partners_partner_idx
    ON intercompany_partners (tenant_id, partner_company_id);

CREATE TABLE IF NOT EXISTS intercompany_documents (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    invoice_id text NOT NULL,
    partner_company_id text NOT NULL,
    partner_invoice_id text NOT NULL,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT intercompany_documents_other_check CHECK (company_id <> partner_company_id),
    CONSTRAINT intercompany_documents_invoice_key UNIQUE (tenant_id, company_id, invoice_id),
    CONSTRAINT intercompany_documents_partner_invoice_key UNIQUE (tenant_id, partner_company_id, partner_invoice_id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT intercompany_documents_partner_fkey FOREIGN KEY (tenant_id, partner_company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT intercompany_documents_invoice_fkey FOREIGN KEY (tenant_id, company_id, invoice_id)
        REFERENCES invoices (tenant_id, company_id, id) ON DELETE CASCADE,
    CONSTRAINT intercompany_documents_partner_invoice_fkey FOREIGN KEY (tenant_id, partner_company_id, partner_invoice_id)
        REFERENCES invoices (tenant_id, company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS intercompany_payments (
    id text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text NOT NULL,
    partner_company_id text NOT NULL,
    payment_number text NOT NULL,
    partner_number text NOT NULL,
    kind text NOT NULL,
    status text DEFAULT 'posted' NOT NULL,
    payment_date date NOT NULL,
    amount numeric(19,4) NOT NULL,
    currency text NOT NULL,
    account_id text NOT NULL,
    due_account_id text NOT NULL,
    base_amount numeric(19,4) NOT NULL,
    partner_account_id text,
    partner_due_account_id text NOT NULL,
    partner_base_amount numeric(19,4) NOT NULL,
    bill_id text,
    partner_payment_id text,
    reference text DEFAULT '' NOT NULL,
    notes text DEFAULT '' NOT NULL,
    journal_id text NOT NULL,
    partner_journal_id text NOT NULL,
    void_journal_id text,
    partner_void_journal_id text,
    void_reason text DEFAULT '' NOT NULL,
    voided_at timestamptz,
    voided_by_id text,
    created_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT intercompany_payments_other_check CHECK (company_id <> partner_company_id),
    CONSTRAINT intercompany_payments_kind_check CHECK (kind IN ('bill', 'expense', 'advance', 'repayment')),
    CONSTRAINT intercompany_payments_status_check CHECK (status IN ('posted', 'voided')),
    CONSTRAINT intercompany_payments_amount_check CHECK (amount > 0 AND base_amount >= 0 AND partner_base_amount >= 0),
    CONSTRAINT intercompany_payments_bill_check CHECK ((kind = 'bill') = (bill_id IS NOT NULL AND partner_payment_id IS NOT NULL)),
    CONSTRAINT intercompany_payments_void_check CHECK (
        (status = 'voided') = (voided_at IS NOT NULL AND void_journal_id IS NOT NULL AND partner_void_journal_id IS NOT NULL)),
    CONSTRAINT intercompany_payments_number_key UNIQUE (tenant_id, company_id, payment_number),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT intercompany_payments_partner_fkey FOREIGN KEY (tenant_id, partner_company_id) REFERENCES companies (tenant_id, id),
    CONSTRAINT intercompany_payments_account_fkey FOREIGN KEY (account_id) REFERENCES chart_of_accounts (id),
    CONSTRAINT intercompany_payments_due_account_fkey FOREIGN KEY (due_account_id) REFERENCES chart_of_accounts (id),
    CONSTRAINT intercompany_payments_partner_account_fkey FOREIGN KEY (partner_account_id) REFERENCES chart_of_accounts (id),
    CONSTRAINT intercompany_payments_partner_due_account_fkey FOREIGN KEY (partner_due_account_id) REFERENCES chart_of_accounts (id),
    CONSTRAINT intercompany_payments_bill_fkey FOREIGN KEY (tenant_id, partner_company_id, bill_id)
        REFERENCES invoices (tenant_id, company_id, id),
    CONSTRAINT intercompany_payments_partner_payment_fkey FOREIGN KEY (tenant_id, partner_company_id, partner_payment_id)
        REFERENCES payments (tenant_id, company_id, id),
    CONSTRAINT intercompany_payments_journal_fkey FOREIGN KEY (tenant_id, company_id, journal_id)
        REFERENCES journals (tenant_id, company_id, id),
    CONSTRAINT intercompany_payments_partner_journal_fkey FOREIGN KEY (tenant_id, partner_company_id, partner_journal_id)
        REFERENCES journals (tenant_id, company_id, id),
    CONSTRAINT intercompany_payments_void_journal_fkey FOREIGN KEY (tenant_id, company_id, void_journal_id)
        REFERENCES journals (tenant_id, company_id, id),
    CONSTRAINT intercompany_payments_partner_void_journal_fkey FOREIGN KEY (tenant_id, partner_company_id, partner_void_journal_id)
        REFERENCES journals (tenant_id, company_id, id)
);
CREATE INDEX IF NOT EXISTS intercompany_payments_company_idx
    ON intercompany_payments (tenant_id, company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS intercompany_payments_partner_idx
    ON intercompany_payments (tenant_id, partner_company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS intercompany_payments_account_ref_idx ON intercompany_payments (account_id);
CREATE INDEX IF NOT EXISTS intercompany_payments_due_account_ref_idx ON intercompany_payments (due_account_id);
CREATE INDEX IF NOT EXISTS intercompany_payments_partner_account_ref_idx
    ON intercompany_payments (partner_account_id) WHERE partner_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intercompany_payments_partner_due_account_ref_idx ON intercompany_payments (partner_due_account_id);
CREATE INDEX IF NOT EXISTS intercompany_payments_bill_ref_idx
    ON intercompany_payments (tenant_id, partner_company_id, bill_id) WHERE bill_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS intercompany_payments_partner_payment_key
    ON intercompany_payments (tenant_id, partner_company_id, partner_payment_id) WHERE partner_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intercompany_payments_journal_ref_idx ON intercompany_payments (tenant_id, company_id, journal_id);
CREATE INDEX IF NOT EXISTS intercompany_payments_partner_journal_ref_idx
    ON intercompany_payments (tenant_id, partner_company_id, partner_journal_id);
CREATE INDEX IF NOT EXISTS intercompany_payments_void_journal_ref_idx
    ON intercompany_payments (tenant_id, company_id, void_journal_id) WHERE void_journal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intercompany_payments_partner_void_journal_ref_idx
    ON intercompany_payments (tenant_id, partner_company_id, partner_void_journal_id) WHERE partner_void_journal_id IS NOT NULL;

DO $erp$
DECLARE
    owned text;
BEGIN
    FOREACH owned IN ARRAY ARRAY['intercompany_partners', 'intercompany_documents', 'intercompany_payments'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', owned);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', owned);
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = owned AND policyname = 'tenant_isolation') THEN
            EXECUTE format(
                'CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
                owned);
        END IF;
    END LOOP;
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
        ('1180', 'intercompany_receivable', 'asset', 'Due from Sister Companies', 'مستحق من الشركات الشقيقة'),
        ('2180', 'intercompany_payable', 'liability', 'Due to Sister Companies', 'مستحق للشركات الشقيقة')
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
          ('1180', 'asset', 'intercompany_receivable'),
          ('2180', 'liability', 'intercompany_payable'))
    ON CONFLICT (tenant_id, company_id, symbol) DO NOTHING;
END
$erp$;
