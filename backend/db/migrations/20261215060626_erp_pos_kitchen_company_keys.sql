-- Migration: 20261215060626_erp_pos_kitchen_company_keys.sql
-- Created by `npm run new-migration -- erp_pos_kitchen_company_keys`
--
-- Kitchen tickets, their items and the modifier tables only had id-only keys
-- (or none), so a ticket item could name another company's product or variant
-- and a ticket another company's register, session, sale or table. Each
-- reference now also carries the company: a composite key to the parent's
-- (tenant_id, company_id, id), plus (tenant_id, company_id) to companies.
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
    CREATE UNIQUE INDEX IF NOT EXISTS cashier_sessions_tenant_company_id_scope_uidx
        ON cashier_sessions (tenant_id, company_id, id);
    CREATE UNIQUE INDEX IF NOT EXISTS pos_kitchen_tickets_tenant_company_id_scope_uidx
        ON pos_kitchen_tickets (tenant_id, company_id, id);
    CREATE UNIQUE INDEX IF NOT EXISTS pos_modifier_groups_tenant_company_id_scope_uidx
        ON pos_modifier_groups (tenant_id, company_id, id);

    FOR k IN
        SELECT * FROM (VALUES
            ('pos_kitchen_tickets', 'company_tenant_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id) REFERENCES companies(tenant_id, id)'),
            ('pos_kitchen_tickets', 'pos_kitchen_tickets_register_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, register_id) REFERENCES registers(tenant_id, company_id, id)'),
            ('pos_kitchen_tickets', 'pos_kitchen_tickets_session_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, session_id) REFERENCES cashier_sessions(tenant_id, company_id, id)'),
            ('pos_kitchen_tickets', 'pos_kitchen_tickets_sale_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, sale_id) REFERENCES sales(tenant_id, company_id, id)'),
            ('pos_kitchen_tickets', 'pos_kitchen_tickets_table_layout_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, table_layout_id) REFERENCES table_layouts(tenant_id, company_id, id)'),
            ('pos_kitchen_ticket_items', 'company_tenant_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id) REFERENCES companies(tenant_id, id)'),
            ('pos_kitchen_ticket_items', 'pos_kitchen_ticket_items_ticket_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, ticket_id) REFERENCES pos_kitchen_tickets(tenant_id, company_id, id) ON DELETE CASCADE'),
            ('pos_kitchen_ticket_items', 'pos_kitchen_ticket_items_product_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, product_id) REFERENCES products(tenant_id, company_id, id)'),
            ('pos_kitchen_ticket_items', 'pos_kitchen_ticket_items_variant_product_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, product_id, variant_id) REFERENCES product_variants(tenant_id, company_id, product_id, id)'),
            ('pos_modifier_groups', 'pos_modifier_groups_tenant_id_fkey',
             'FOREIGN KEY (tenant_id) REFERENCES tenants(id)'),
            ('pos_modifier_groups', 'company_tenant_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id) REFERENCES companies(tenant_id, id)'),
            ('pos_modifier_options', 'pos_modifier_options_tenant_id_fkey',
             'FOREIGN KEY (tenant_id) REFERENCES tenants(id)'),
            ('pos_modifier_options', 'company_tenant_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id) REFERENCES companies(tenant_id, id)'),
            ('pos_modifier_options', 'pos_modifier_options_group_scope_fkey',
             'FOREIGN KEY (tenant_id, company_id, group_id) REFERENCES pos_modifier_groups(tenant_id, company_id, id) ON DELETE CASCADE')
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
