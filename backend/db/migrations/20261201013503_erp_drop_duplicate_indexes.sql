-- Migration: erp_drop_duplicate_indexes
-- Created by `npm run new-migration -- erp_drop_duplicate_indexes`
--
-- The ERP baseline (002) carries seven pairs of indexes with identical
-- definitions. Each pair doubles the write cost of its table for no read
-- benefit. One of each pair is dropped here; the survivor is named in the
-- comment. users_tenant_id_id_key is the UNIQUE constraint nine composite
-- foreign keys depend on, so its plain twin is the one that goes.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md).

DROP INDEX IF EXISTS users_tenant_id_scope_uidx;              -- users_tenant_id_id_key (tenant_id, id)
DROP INDEX IF EXISTS idx_users_tenant_id;                     -- idx_users_tenant (tenant_id)
DROP INDEX IF EXISTS idx_companies_tenant_deleted_archived;   -- idx_companies_tenant (tenant_id) WHERE deleted_at IS NULL
DROP INDEX IF EXISTS idx_workflow_feedback_execution_id;      -- idx_workflow_feedback_execution (execution_id) WHERE deleted_at IS NULL
DROP INDEX IF EXISTS idx_product_variants_product_id;             -- idx_product_variants_product (product_id)
DROP INDEX IF EXISTS idx_payslips_payroll_run_id;                 -- idx_payslips_run (payroll_run_id)
DROP INDEX IF EXISTS idx_stock_movements_product_id;              -- idx_stock_movements_product (product_id)
