-- Migration: 20261215060638_erp_backup_tables_runtime_access.sql
-- Created by `npm run new-migration -- erp_backup_tables_runtime_access`
--
-- Six tables keep the rows old data migrations replaced, for recovery. They
-- have no tenant_id and no row-level security, and the runtime role's grants
-- (re-applied on every boot to every table in the suite schemas) let any
-- request's SQL read every tenant's backed-up rows. No code reads them.
--
-- Dropping them would throw away the only copy of what those migrations
-- changed, and a REVOKE would be undone by the next boot's grants. Instead
-- each gets forced row-level security with a policy that matches no row: the
-- runtime role (NOBYPASSRLS) reads and writes nothing, while a superuser or a
-- BYPASSRLS role can still read them for recovery.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside a DO block that
-- sqlc does not read.

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file), and on a new database the
-- database default is not in effect yet: name every schema this file needs.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'migration_000093_coupon_discount_type_backup',
        'migration_000094_promotion_rows_backup',
        'migration_000094_promotion_schema_state',
        'migration_000096_invoice_metadata_state',
        'migration_000097_pricing_graph_backup',
        'noor_product_thumbnail_backups'
    ]
    LOOP
        CONTINUE WHEN to_regclass(t) IS NULL;
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        IF NOT EXISTS (
            SELECT 1 FROM pg_policy WHERE polrelid = to_regclass(t) AND polname = 'no_runtime_access'
        ) THEN
            EXECUTE format('CREATE POLICY no_runtime_access ON %I USING (false) WITH CHECK (false)', t);
        END IF;
    END LOOP;
END
$erp$;
