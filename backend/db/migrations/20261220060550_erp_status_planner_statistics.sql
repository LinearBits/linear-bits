-- Migration: 20261220060550_erp_status_planner_statistics.sql
-- Reports compare the lower-cased status of a journal or a sale. Without
-- statistics on that expression the planner takes each value for half a percent
-- of the rows, when nearly every row matches, and joins the ledger and the sale
-- lines one index probe at a time. ANALYZE fills the statistics now rather than
-- at the next autovacuum.

CREATE STATISTICS IF NOT EXISTS stx_journals_status_lower
    ON (lower(status)) FROM journals;

CREATE STATISTICS IF NOT EXISTS stx_sales_status_lower
    ON (lower(COALESCE(status, ''))) FROM sales;

ANALYZE journals;
ANALYZE sales;
