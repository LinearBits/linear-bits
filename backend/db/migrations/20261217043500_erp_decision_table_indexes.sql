-- Migration: 20261217043500_erp_decision_table_indexes.sql
-- Performance indexes for ERP decision table resolution, published revision
-- lookup (FindPublishedContaining / PublishedRef / ListPublishedRefs), and
-- company-wide decision table listings.

CREATE INDEX IF NOT EXISTS idx_code_revisions_published_logic_content_gin
  ON kernel.code_revisions USING gin (content jsonb_path_ops)
  WHERE resource_type = 'logic' AND status = 'published';

CREATE INDEX IF NOT EXISTS idx_code_revisions_published_scope
  ON kernel.code_revisions (tenant_id, company_id, resource_type, resource_id, revision_number DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_decision_tables_company_updated
  ON automation.decision_tables (tenant_id, company_id, updated_at DESC, id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_decision_tables_published_revision
  ON automation.decision_tables (tenant_id, company_id, published_revision_id)
  WHERE deleted_at IS NULL AND published_revision_id IS NOT NULL;
