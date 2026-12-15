-- Migration: 20261215060627_erp_currencies_unique_per_company.sql
-- Created by `npm run new-migration -- erp_currencies_unique_per_company`
--
-- The currency entity is company-scoped, but its code was unique per tenant,
-- so a second company of the tenant could not add a currency the first one
-- already had. The code is now unique per company (rows the tenant keeps
-- without a company count as one more company). Platform rows (no tenant) stay
-- keyed by their id, which is the code.
--
-- Any two live rows equal on the new key were already equal on the old one
-- (same tenant and code), so building it cannot fail on existing data. Nothing
-- names the old index in ON CONFLICT.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside a DO block that
-- sqlc does not read.

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file), and on a new database the
-- database default is not in effect yet: name every schema this file needs.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS ux_currencies_company_code
        ON currencies (tenant_id, company_id, code) NULLS NOT DISTINCT
        WHERE deleted_at IS NULL AND tenant_id IS NOT NULL;

    DROP INDEX IF EXISTS ux_currencies_tenant_code;
END
$erp$;
