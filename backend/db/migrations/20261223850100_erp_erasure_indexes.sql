-- Migration: 20261223850100_erp_erasure_indexes.sql
--
-- erase_workspace_rows deletes customers, products, sales and the history of
-- changes by the thousand. For every deleted row the database looks for rows
-- that still point at it, in the whole table and not only the workspace's part.
-- The columns below had no index to look with, so each look read the table from
-- start to end: with a few hundred thousand changes on the server the erasure of
-- one workspace ran into its 30 minutes, was rolled back and never ended.
--
-- Columns that are mostly empty only index the rows that have a value.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

CREATE INDEX IF NOT EXISTS bank_statement_lines_ledger_id_ref_idx ON bank_statement_lines (ledger_id) WHERE ledger_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS comments_parent_id_ref_idx ON comments (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS commission_entries_sale_id_ref_idx ON commission_entries (sale_id) WHERE sale_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS customer_transactions_customer_id_ref_idx ON customer_transactions (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS entity_revisions_rollback_from_id_ref_idx ON entity_revisions (rollback_from_id) WHERE rollback_from_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS forecast_predictions_product_id_ref_idx ON forecast_predictions (product_id);
CREATE INDEX IF NOT EXISTS gift_card_transactions_sale_id_ref_idx ON gift_card_transactions (sale_id) WHERE sale_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS gift_cards_customer_id_ref_idx ON gift_cards (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS goods_receipts_supplier_id_ref_idx ON goods_receipts (supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS invoice_allocations_invoice_id_ref_idx ON invoice_allocations (invoice_id);
CREATE INDEX IF NOT EXISTS invoices_credited_invoice_id_ref_idx ON invoices (credited_invoice_id) WHERE credited_invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS loyalty_ledgers_customer_id_ref_idx ON loyalty_ledgers (customer_id);
CREATE INDEX IF NOT EXISTS payroll_leave_days_leave_request_id_ref_idx ON payroll_leave_days (leave_request_id) WHERE leave_request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payroll_leave_days_payslip_id_ref_idx ON payroll_leave_days (payslip_id);
CREATE INDEX IF NOT EXISTS payslip_lines_payslip_id_ref_idx ON payslip_lines (payslip_id);
CREATE INDEX IF NOT EXISTS price_histories_product_id_ref_idx ON price_histories (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS product_attributes_product_id_ref_idx ON product_attributes (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS receipts_customer_id_ref_idx ON receipts (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS returns_customer_id_ref_idx ON returns (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS serial_numbers_batch_id_ref_idx ON serial_numbers (batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS serial_numbers_product_variant_id_ref_idx ON serial_numbers (product_variant_id) WHERE product_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS serial_numbers_purchase_order_id_ref_idx ON serial_numbers (purchase_order_id) WHERE purchase_order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS serial_numbers_sale_id_ref_idx ON serial_numbers (sale_id) WHERE sale_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_adjustments_product_id_ref_idx ON stock_adjustments (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_adjustments_product_variant_id_ref_idx ON stock_adjustments (product_variant_id) WHERE product_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_count_items_batch_id_ref_idx ON stock_count_items (batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_count_items_product_variant_id_ref_idx ON stock_count_items (product_variant_id) WHERE product_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_reservations_product_variant_id_ref_idx ON stock_reservations (product_variant_id) WHERE product_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_transfer_items_batch_id_ref_idx ON stock_transfer_items (batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_transfer_items_product_variant_id_ref_idx ON stock_transfer_items (product_variant_id) WHERE product_variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS transaction_ledgers_supplier_id_ref_idx ON transaction_ledgers (supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS vendor_quotations_supplier_id_ref_idx ON vendor_quotations (supplier_id) WHERE supplier_id IS NOT NULL;
