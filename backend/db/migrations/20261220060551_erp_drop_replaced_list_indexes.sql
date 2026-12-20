-- Migration: 20261220060551_erp_drop_replaced_list_indexes.sql
-- The partial indexes whose keys 20261220060549 indexes over every row.
-- Dropping one needs the table's exclusive lock, so it is apart from the builds.

DO $$
DECLARE
    previous text := current_setting('lock_timeout');
BEGIN
    PERFORM set_config('lock_timeout', '3s', true);
    FOR attempt IN 1..20 LOOP
        BEGIN
            LOCK TABLE customers, journals, payments, sales, transaction_ledgers
                IN ACCESS EXCLUSIVE MODE;
            EXIT;
        EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
            IF attempt = 20 THEN
                RAISE;
            END IF;
            PERFORM pg_sleep(0.5);
        END;
    END LOOP;
    PERFORM set_config('lock_timeout', previous, true);
END $$;

DROP INDEX IF EXISTS idx_sales_entity_list;                        -- idx_sales_company_created
DROP INDEX IF EXISTS idx_customers_entity_list;                    -- idx_customers_company_created
DROP INDEX IF EXISTS idx_payments_list_scope;                      -- idx_payments_company_paid
DROP INDEX IF EXISTS idx_transaction_ledgers_tenant_company_date;  -- idx_transaction_ledgers_company_posted
DROP INDEX IF EXISTS idx_journals_company_date;                    -- idx_journals_company_journal_date
