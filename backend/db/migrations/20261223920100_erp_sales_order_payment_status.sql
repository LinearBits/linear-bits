-- Migration: 20261223920100_erp_sales_order_payment_status.sql
--
-- What the customer has paid of the sales orders there are, by the rule finance
-- keeps it by from now on (syncOrderPaymentStatus): an order billed in full is
-- paid once none of its invoices is owed, whatever they came to.
--
-- On its own, so the orders stay readable while it runs: 20261223110100 locks
-- the table against everybody.
--
-- Migrations run as an owner that bypasses row-level security.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

UPDATE sales_orders o
SET payment_status = CASE
        WHEN o.status = 'invoiced' AND i.issued > 0 AND i.due < 0.00005 THEN 'paid'
        WHEN o.total > 0 AND i.paid >= o.total - 0.00005 THEN 'paid'
        WHEN i.paid > 0 THEN 'partially_paid'
        ELSE 'unpaid' END
FROM (
    SELECT s.id, COUNT(i.id) AS issued, COALESCE(SUM(i.amount_paid), 0) AS paid, COALESCE(SUM(i.balance_due), 0) AS due
    FROM sales_orders s
    LEFT JOIN invoices i
      ON i.tenant_id = s.tenant_id AND i.company_id = s.company_id AND i.sales_order_id = s.id
     AND i.deleted_at IS NULL AND i.status IN ('sent', 'partially_paid', 'paid', 'overdue')
     AND COALESCE(i.invoice_type, 'sales') = 'sales'
    WHERE s.payment_status IS NULL
    GROUP BY s.id
) i
WHERE i.id = o.id AND o.payment_status IS NULL;
