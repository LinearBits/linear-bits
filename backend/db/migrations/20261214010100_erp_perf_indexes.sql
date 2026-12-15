-- Migration: 20261214010100_erp_perf_indexes.sql
-- Created by `npm run new-migration -- erp_perf_indexes`
--
-- Additive ERP suite performance indexes (F117). All suite tables remain
-- unqualified inside a DO block so search_path resolution works across every
-- ERP_SUITE_SCHEMAS layout and sqlc stays clean.

DO $erp$
BEGIN
    CREATE INDEX IF NOT EXISTS idx_payments_scope_reference
        ON payments (tenant_id, company_id, reference_type, reference_id)
        WHERE deleted_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_payments_return_refund_return_id
        ON payments (tenant_id, company_id, (raw_payload->>'return_id'))
        WHERE payment_type = 'return_refund' AND deleted_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_webhook_delivery_queue_status_updated
        ON webhook_delivery_queue (status, updated_at, id)
        WHERE deleted_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_notifications_scope_user_type_entity
        ON notifications (tenant_id, company_id, auth_user_id, type, entity_id)
        WHERE deleted_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_sale_items_tenant_sale
        ON sale_items (tenant_id, sale_id)
        WHERE deleted_at IS NULL;
END
$erp$;
