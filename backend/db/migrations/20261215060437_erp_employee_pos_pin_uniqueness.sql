-- Migration: 20261215060437_erp_employee_pos_pin_uniqueness.sql
-- Created by `npm run new-migration -- erp_employee_pos_pin_uniqueness`
--
-- A till PIN belongs to one employee per company. PINs are stored as bcrypt
-- hashes, which are salted, so equal PINs never compare equal in the database.
-- Setting a PIN now also stores pos_pin_fingerprint: an HMAC-SHA256 of the PIN
-- bound to the tenant, keyed with a secret derived from APP_ENCRYPTION_KEY
-- (never stored here), so a copy of the database alone cannot be searched for
-- PINs. A partial unique index over the employees who have not left (a leaver's
-- PIN is cleared when their employment ends) refuses a second employee of the
-- company the same PIN, also when two PINs are set at the same moment.
--
-- Existing PINs have no fingerprint (the PINs themselves are not known), so
-- they take no part until they are next set; duplicates already in place do not
-- stop this migration.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md). The statements sit in a DO
-- block because sqlc, which reads every migration and has no search_path,
-- cannot resolve an unqualified suite table in ALTER TABLE; it does not look
-- inside a DO body.

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file), and on a new database the
-- database default is not in effect yet: name every schema this file needs.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
BEGIN
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS pos_pin_fingerprint text;

    COMMENT ON COLUMN employees.pos_pin_fingerprint IS
        'Keyed HMAC-SHA256 of the till PIN (tenant-bound, server key); keeps PINs unique per company among employees who have not left. Cleared with pos_pin_hash.';

    CREATE UNIQUE INDEX IF NOT EXISTS employees_pos_pin_fingerprint_uidx
        ON employees (tenant_id, company_id, pos_pin_fingerprint)
        WHERE pos_pin_fingerprint IS NOT NULL
          AND deleted_at IS NULL
          AND COALESCE(employment_status, 'active') NOT IN ('terminated', 'resigned');
END
$erp$;
