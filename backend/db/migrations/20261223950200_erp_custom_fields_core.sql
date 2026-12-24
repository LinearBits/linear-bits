-- Migration: 20261223950200_erp_custom_fields_core.sql
--
-- Extends company-defined custom fields to additional core SMB records:
-- quotations, sales deliveries, returns, RMA requests, payments, expenses,
-- journal entries (journals), leave requests, and purchase requests.
--
-- Tables are written unqualified so this resolves in every ERP_SUITE_SCHEMAS
-- layout (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
DECLARE
    target text;
BEGIN
    ALTER TABLE custom_field_definitions DROP CONSTRAINT IF EXISTS custom_field_definitions_entity_check;
    ALTER TABLE custom_field_definitions ADD CONSTRAINT custom_field_definitions_entity_check CHECK (
        entity_type IN (
            'Customer', 'Vendor', 'Product', 'Employee', 'SalesOrder', 'PurchaseOrder', 'Invoice', 'Project', 'FixedAsset',
            'Quotation', 'SalesDelivery', 'Return', 'RmaRequest', 'Payment', 'Expense', 'JournalEntry', 'LeaveRequest', 'PurchaseRequest'
        )
    );

    FOREACH target IN ARRAY ARRAY[
        'quotations',
        'sales_deliveries',
        'returns',
        'rma_requests',
        'payments',
        'expenses',
        'journals',
        'leave_requests',
        'purchase_requests'
    ] LOOP
        EXECUTE format(
            'ALTER TABLE %I ADD COLUMN IF NOT EXISTS custom_fields jsonb DEFAULT ''{}''::jsonb NOT NULL',
            target
        );
        EXECUTE format(
            'CREATE INDEX IF NOT EXISTS %I ON %I USING gin (custom_fields jsonb_path_ops) WHERE custom_fields <> ''{}''::jsonb',
            target || '_custom_fields_idx', target
        );
    END LOOP;
END
$erp$;
