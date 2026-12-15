-- Migration: 20261215060635_erp_company_required_on_scoped_tables.sql
-- Created by `npm run new-migration -- erp_company_required_on_scoped_tables`
--
-- These company-scoped business tables required a tenant and company only once
-- a reference (customer, event, asset, ...) was set, so a row without one could
-- still be written, and then belonged to no company: invisible to every
-- company's API, and outside every composite company key. Each now requires
-- both. Every writer (the entity API, the module SQL, and Pad's feedback and
-- Calendly SQL) already sets them.
--
-- Tables whose rows legitimately have no company keep allowing it: platform or
-- tenant-wide rows (currencies, units, cash reasons, task templates, roles,
-- role templates, user roles, tenant modules, system settings, subscription
-- plans, dashboards), tenant infrastructure (audit logs, idempotency records,
-- dead outbox events, entity revisions, approval nonces, import metrics and
-- rejections, balance split logs, serverless functions), Pad's collab boards,
-- POS device audit events and sessions without a user.
--
-- Each check is added NOT VALID and then validated. One whose existing rows do
-- not all pass stays NOT VALID with a warning naming it: new writes are still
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
    t text;
    name text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'appointments', 'customers', 'depreciation_entries', 'depreciation_schedules',
        'event_sessions', 'issued_tickets', 'reservations', 'rfqs', 'rma_items',
        'rma_requests', 'support_cases', 'ticket_comments', 'ticket_types', 'tickets',
        'vendor_contracts'
    ]
    LOOP
        name := t || '_company_required_chk';
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass(t) AND conname = name
        ) THEN
            EXECUTE format(
                'ALTER TABLE %I ADD CONSTRAINT %I CHECK (tenant_id IS NOT NULL AND company_id IS NOT NULL) NOT VALID',
                t, name);
        END IF;
        IF EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass(t) AND conname = name AND NOT convalidated
        ) THEN
            BEGIN
                EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', t, name);
            EXCEPTION WHEN check_violation THEN
                RAISE WARNING '%.% stays NOT VALID: existing rows have no company; new writes are checked', t, name;
            END;
        END IF;
    END LOOP;
END
$erp$;
