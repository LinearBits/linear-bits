-- Migration: 20261223130100_erp_salesperson.sql
--
-- Who sold it, on every sales document. sales_orders has had sales_rep_id since
-- the first schema; a quotation, an invoice, a recurring invoice and a till sale
-- now name the salesperson too. It is an employee of the company and is what commission is
-- earned by. Empty means nobody was named: a till sale then belongs to its
-- cashier, and an order or an invoice to no one. Every row before this
-- migration stays empty.
--
-- The key on sales_orders is NOT VALID: an order may name somebody a very old
-- import made up. New and changed values are checked.
--
-- The changes run inside a DO block because sqlc cannot resolve an unqualified
-- suite table (see docs/DATABASE.md).

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE quotations ADD COLUMN IF NOT EXISTS sales_rep_id text;
    ALTER TABLE quotations DROP CONSTRAINT IF EXISTS quotations_sales_rep_scope_fkey;
    ALTER TABLE quotations ADD CONSTRAINT quotations_sales_rep_scope_fkey
        FOREIGN KEY (tenant_id, company_id, sales_rep_id) REFERENCES employees (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS quotations_sales_rep_id_idx
        ON quotations (sales_rep_id) WHERE sales_rep_id IS NOT NULL;

    ALTER TABLE sales_orders DROP CONSTRAINT IF EXISTS sales_orders_sales_rep_scope_fkey;
    ALTER TABLE sales_orders ADD CONSTRAINT sales_orders_sales_rep_scope_fkey
        FOREIGN KEY (tenant_id, company_id, sales_rep_id) REFERENCES employees (tenant_id, company_id, id) NOT VALID;
    CREATE INDEX IF NOT EXISTS sales_orders_sales_rep_id_idx
        ON sales_orders (sales_rep_id) WHERE sales_rep_id IS NOT NULL;

    ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sales_rep_id text;
    ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_sales_rep_scope_fkey;
    ALTER TABLE invoices ADD CONSTRAINT invoices_sales_rep_scope_fkey
        FOREIGN KEY (tenant_id, company_id, sales_rep_id) REFERENCES employees (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS invoices_sales_rep_id_idx
        ON invoices (sales_rep_id) WHERE sales_rep_id IS NOT NULL;

    ALTER TABLE recurring_invoices ADD COLUMN IF NOT EXISTS sales_rep_id text;
    ALTER TABLE recurring_invoices DROP CONSTRAINT IF EXISTS recurring_invoices_sales_rep_scope_fkey;
    ALTER TABLE recurring_invoices ADD CONSTRAINT recurring_invoices_sales_rep_scope_fkey
        FOREIGN KEY (tenant_id, company_id, sales_rep_id) REFERENCES employees (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS recurring_invoices_sales_rep_id_idx
        ON recurring_invoices (sales_rep_id) WHERE sales_rep_id IS NOT NULL;

    ALTER TABLE sales ADD COLUMN IF NOT EXISTS sales_rep_id text;
    ALTER TABLE sales DROP CONSTRAINT IF EXISTS sales_sales_rep_scope_fkey;
    ALTER TABLE sales ADD CONSTRAINT sales_sales_rep_scope_fkey
        FOREIGN KEY (tenant_id, company_id, sales_rep_id) REFERENCES employees (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS sales_sales_rep_id_idx
        ON sales (sales_rep_id) WHERE sales_rep_id IS NOT NULL;
END
$erp$;
