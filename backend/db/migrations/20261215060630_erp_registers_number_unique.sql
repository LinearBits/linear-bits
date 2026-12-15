-- Migration: 20261215060630_erp_registers_number_unique.sql
-- Created by `npm run new-migration -- erp_registers_number_unique`
--
-- Register numbers (REG-01, ...) were computed as the company's highest number
-- plus one, with nothing to stop two registers created at the same moment from
-- taking the same one. A live register's number is now unique in its company
-- (ignoring case and surrounding spaces, as ticket numbers are); the generator
-- also allocates through the company's "register" document sequence, whose row
-- lock serialises concurrent creates.
--
-- Live duplicates already in place would stop the index, so every live
-- register after the first (oldest) with a number gets the company's next free
-- REG-nn; a notice names each one renumbered. Retired registers keep their
-- numbers and take no part.
--
-- Suite tables are written unqualified so this resolves in every
-- ERP_SUITE_SCHEMAS layout (see docs/DATABASE.md), inside a DO block that
-- sqlc does not read.

-- An earlier migration of the same run may have narrowed the session's
-- search_path (SET without LOCAL outlives its file), and on a new database the
-- database default is not in effect yet: name every schema this file needs.
SET LOCAL search_path TO public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;

DO $erp$
DECLARE
    r record;
BEGIN
    FOR r IN
        WITH ranked AS (
            SELECT id, tenant_id, company_id, register_number,
                   row_number() OVER (
                       PARTITION BY tenant_id, company_id, upper(btrim(register_number))
                       ORDER BY created_at, id
                   ) AS dup_rank
            FROM registers
            WHERE deleted_at IS NULL
              AND register_number IS NOT NULL
              AND btrim(register_number) <> ''
        ),
        dups AS (
            SELECT id, tenant_id, company_id, register_number,
                   row_number() OVER (PARTITION BY tenant_id, company_id ORDER BY register_number, id) AS offset_in_company
            FROM ranked
            WHERE dup_rank > 1
        ),
        highest AS (
            SELECT tenant_id, company_id,
                   max(GREATEST(
                       COALESCE(substring(upper(btrim(register_number)) FROM '^REG-0*([0-9]{1,9})$')::int, 0),
                       COALESCE(substring(upper(btrim(code)) FROM '^REG-0*([0-9]{1,9})$')::int, 0)
                   )) AS n
            FROM registers
            GROUP BY tenant_id, company_id
        )
        SELECT d.id, d.register_number,
               format('REG-%s', lpad((h.n + d.offset_in_company)::text, 2, '0')) AS new_number
        FROM dups d
        JOIN highest h ON h.tenant_id IS NOT DISTINCT FROM d.tenant_id
                      AND h.company_id IS NOT DISTINCT FROM d.company_id
    LOOP
        UPDATE registers SET register_number = r.new_number, updated_at = now() WHERE id = r.id;
        RAISE NOTICE 'register % renumbered from % to %: another live register of its company had that number',
            r.id, r.register_number, r.new_number;
    END LOOP;

    CREATE UNIQUE INDEX IF NOT EXISTS ux_registers_company_register_number
        ON registers (tenant_id, company_id, upper(btrim(register_number)))
        WHERE register_number IS NOT NULL
          AND btrim(register_number) <> ''
          AND deleted_at IS NULL;
END
$erp$;
