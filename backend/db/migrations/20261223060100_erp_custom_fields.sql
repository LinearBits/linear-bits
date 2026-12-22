-- Migration: 20261223060100_erp_custom_fields.sql
--
-- Fields a company adds to its own records.
--
-- custom_field_definitions says which fields a record type has: its key, the
-- name people see, what it holds (text, number, date, yes or no, one of a list
-- of choices) and whether it must be filled in. company_id limits a field to
-- one company; without it every company of the workspace has the field. A field
-- is retired, never deleted, because the records keep their values.
--
-- The values are in custom_fields of the record itself, an object by field key.
-- The partial index holds only the records that have a value, so a company
-- without fields of its own pays nothing for it.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE TABLE IF NOT EXISTS custom_field_definitions (
    id text DEFAULT (gen_random_uuid())::text NOT NULL PRIMARY KEY,
    tenant_id uuid NOT NULL,
    company_id text,
    entity_type text NOT NULL,
    field_key text NOT NULL,
    label text NOT NULL,
    field_type text NOT NULL,
    options jsonb DEFAULT '[]'::jsonb NOT NULL,
    help_text text DEFAULT '' NOT NULL,
    is_required boolean DEFAULT false NOT NULL,
    show_in_list boolean DEFAULT false NOT NULL,
    position integer DEFAULT 0 NOT NULL,
    retired_at timestamptz,
    created_by_id text,
    updated_by_id text,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT custom_field_definitions_entity_check CHECK (
        entity_type IN ('Customer', 'Vendor', 'Product', 'Employee', 'SalesOrder', 'PurchaseOrder', 'Invoice', 'Project', 'FixedAsset')
    ),
    CONSTRAINT custom_field_definitions_key_check CHECK (field_key ~ '^[a-z][a-z0-9_]{0,39}$'),
    CONSTRAINT custom_field_definitions_type_check CHECK (field_type IN ('text', 'number', 'date', 'yes_no', 'choice')),
    CONSTRAINT custom_field_definitions_options_check CHECK (
        jsonb_typeof(options) = 'array' AND (field_type = 'choice') = (jsonb_array_length(options) > 0)
    ),
    CONSTRAINT custom_field_definitions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES tenants (id),
    CONSTRAINT company_tenant_scope_fkey FOREIGN KEY (tenant_id, company_id) REFERENCES companies (tenant_id, id)
);

-- One key per record type and company. That a company's key is not also one of
-- the whole workspace's is checked when a field is added.
CREATE UNIQUE INDEX IF NOT EXISTS custom_field_definitions_key_uidx
    ON custom_field_definitions (tenant_id, entity_type, field_key, COALESCE(company_id, ''));
CREATE INDEX IF NOT EXISTS custom_field_definitions_company_idx
    ON custom_field_definitions (tenant_id, company_id, entity_type);

ALTER TABLE custom_field_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_field_definitions FORCE ROW LEVEL SECURITY;

DO $erp$
DECLARE
    target text;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'custom_field_definitions' AND policyname = 'tenant_isolation'
    ) THEN
        CREATE POLICY tenant_isolation ON custom_field_definitions
            USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
    END IF;

    ALTER TABLE customers ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE vendors ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE products ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE sales_orders ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE projects ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;
    ALTER TABLE fixed_assets ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT '{}'::jsonb NOT NULL;

    FOREACH target IN ARRAY ARRAY['customers', 'vendors', 'products', 'employees', 'sales_orders',
        'purchase_orders', 'invoices', 'projects', 'fixed_assets'] LOOP
        EXECUTE format(
            'CREATE INDEX IF NOT EXISTS %I ON %I USING gin (custom_fields jsonb_path_ops) WHERE custom_fields <> ''{}''::jsonb',
            target || '_custom_fields_idx', target
        );
    END LOOP;
END
$erp$;
