-- Migration: 20261218113000_erp_pos_staff_scope_and_session_fallback.sql
--
-- 1. Location & register scope for POS staff (`employees.allowed_warehouse_ids`,
--    `employees.allowed_register_ids`): empty arrays permit any register in the
--    company; non-empty arrays restrict PIN/badge login to those locations or
--    registers.
-- 2. POS-only user accounts (`users.pos_only`): distinguishes till-only staff
--    (PIN/badge login on paired POS terminals, no back-office ERP login) from
--    back-office ERP system users.
-- 3. Postgres fallback store (`pos_ephemeral_kv`) for POS pairing links, PIN
--    lockout counters, device epochs, and revoked till tokens when Redis is not
--    configured (e.g. single-instance embedded deployments).
-- 4. Reporting indexes on sales & returns by register and date for fast hourly,
--    daily, weekly, and location-filtered analytics.

SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE employees
        ADD COLUMN IF NOT EXISTS allowed_warehouse_ids text[] NOT NULL DEFAULT '{}'::text[],
        ADD COLUMN IF NOT EXISTS allowed_register_ids  text[] NOT NULL DEFAULT '{}'::text[];

    COMMENT ON COLUMN employees.allowed_warehouse_ids IS
        'Optional warehouse (location) IDs this employee may sign into on POS terminals. Empty means all locations in the company.';
    COMMENT ON COLUMN employees.allowed_register_ids IS
        'Optional register IDs this employee may sign into on POS terminals. Empty means all registers in allowed locations.';

    ALTER TABLE users
        ADD COLUMN IF NOT EXISTS pos_only boolean NOT NULL DEFAULT false;

    COMMENT ON COLUMN users.pos_only IS
        'True for till-only POS staff accounts (PIN/badge on paired terminals only; blocked from ERP back-office login).';

    CREATE TABLE IF NOT EXISTS pos_ephemeral_kv (
        key        text PRIMARY KEY,
        value      jsonb NOT NULL DEFAULT '{}'::jsonb,
        expires_at timestamptz NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_pos_ephemeral_kv_expires_at
        ON pos_ephemeral_kv (expires_at);

    CREATE INDEX IF NOT EXISTS idx_sales_tenant_company_register_date
        ON sales (tenant_id, company_id, register_id, sale_date)
        WHERE deleted_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_returns_tenant_company_register_date
        ON returns (tenant_id, company_id, register_id, return_date)
        WHERE deleted_at IS NULL;
END
$erp$;
