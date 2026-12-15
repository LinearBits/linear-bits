-- Migration: 20261215060634_erp_company_scoped_child_keys.sql
-- Created by `npm run new-migration -- erp_company_scoped_child_keys`
--
-- Company-scoped rows that pointed at another company-scoped row by id alone
-- could point across companies. Each such reference now also has a composite
-- key on (tenant_id, company_id, <column>) to the parent's
-- (tenant_id, company_id, id), as the rest of the schema does:
--   employee certifications -> employees, workflow run waits -> executions,
--   ticket duplicates -> tickets, credit notes -> the invoice they credit,
--   credit refund allocations -> the refund payment, and workflows' and
--   decision tables' published revision -> code_revisions.
-- The id-only keys stay; they keep their delete actions.
--
-- Left id-only on purpose: references to tenant-wide or platform rows (plans,
-- roles, modules, units, cash reasons, task templates), to Pad tables
-- (profiles, credentials, interview sessions, collab boards, Calendly event
-- types), and the Calendly booking side tables, which have no company column.
--
-- Keys are added NOT VALID and then validated. A key whose existing rows do
-- not all match stays NOT VALID with a warning naming it: new writes are still
-- checked, and the rows can be repaired before validating it by hand.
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
    k record;
BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS workflow_executions_tenant_company_id_scope_uidx
        ON workflow_executions (tenant_id, company_id, id);
    CREATE UNIQUE INDEX IF NOT EXISTS payments_tenant_company_id_scope_uidx
        ON payments (tenant_id, company_id, id);
    CREATE INDEX IF NOT EXISTS idx_tickets_duplicate_of
        ON tickets (tenant_id, company_id, duplicate_of)
        WHERE duplicate_of IS NOT NULL;

    FOR k IN
        SELECT * FROM (VALUES
            ('employee_certifications', 'company_tenant_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id) REFERENCES companies(tenant_id, id)'),
            ('employee_certifications', 'employee_certifications_employee_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, employee_id) REFERENCES employees(tenant_id, company_id, id) ON DELETE CASCADE'),
            ('workflow_run_waits', 'company_tenant_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id) REFERENCES companies(tenant_id, id)'),
            ('workflow_run_waits', 'workflow_run_waits_execution_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, execution_id) REFERENCES workflow_executions(tenant_id, company_id, id) ON DELETE CASCADE'),
            ('tickets', 'tickets_duplicate_of_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, duplicate_of) REFERENCES tickets(tenant_id, company_id, id) ON DELETE SET NULL (duplicate_of)'),
            ('invoices', 'invoices_credited_invoice_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, credited_invoice_id) REFERENCES invoices(tenant_id, company_id, id) ON DELETE RESTRICT'),
            ('credit_refund_allocations', 'credit_refund_allocations_refund_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, refund_id) REFERENCES payments(tenant_id, company_id, id)'),
            ('workflows', 'workflows_published_revision_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, published_revision_id) REFERENCES code_revisions(tenant_id, company_id, id)'),
            ('decision_tables', 'decision_tables_published_revision_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, published_revision_id) REFERENCES code_revisions(tenant_id, company_id, id)')
        ) AS v(tbl, name, def)
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass(k.tbl) AND conname = k.name
        ) THEN
            EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I %s NOT VALID', k.tbl, k.name, k.def);
        END IF;
        IF EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass(k.tbl) AND conname = k.name AND NOT convalidated
        ) THEN
            BEGIN
                EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', k.tbl, k.name);
            EXCEPTION WHEN foreign_key_violation THEN
                RAISE WARNING '%.% stays NOT VALID: existing rows reference another company; new writes are checked',
                    k.tbl, k.name;
            END;
        END IF;
    END LOOP;
END
$erp$;
