-- Migration: 20261215060629_erp_users_email_keys_skip_deleted.sql
-- Created by `npm run new-migration -- erp_users_email_keys_skip_deleted`
--
-- Sign-in finds an account by email across every tenant (FindByEmail without a
-- tenant scope), so an email must stay unique among live accounts in the whole
-- database: users_email_key keeps that. A soft-deleted account can no longer
-- sign in (every lookup filters deleted_at), yet it still held its email in
-- users_email_key and in the two per-tenant email keys, so the address could
-- never be used again. The three keys now cover live rows only. Each new key
-- covers a subset of the rows the old one did, so building it cannot fail.
--
-- users_email_key keeps its name: user create and update map that name to
-- their email error. idx_users_tenant_email indexed the same live rows as the
-- new idx_users_email_unique without enforcing anything, so it goes.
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
    users_schema text := (
        SELECT n.nspname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.oid = to_regclass('users')
    );
BEGIN
    FOR k IN
        SELECT * FROM (VALUES
            ('users_email_key',
             'CREATE UNIQUE INDEX users_email_key ON users (email) WHERE NOT linearbits_member AND deleted_at IS NULL'),
            ('idx_users_email_unique',
             'CREATE UNIQUE INDEX idx_users_email_unique ON users (tenant_id, email) WHERE email IS NOT NULL AND email <> '''' AND deleted_at IS NULL'),
            ('idx_users_tenant_email_unique',
             'CREATE UNIQUE INDEX idx_users_tenant_email_unique ON users (tenant_id, lower(email)) WHERE status <> ''duplicate_merged'' AND deleted_at IS NULL')
        ) AS v(name, def)
    LOOP
        IF EXISTS (
            SELECT 1
            FROM pg_index i
            JOIN pg_class c ON c.oid = i.indexrelid
            WHERE i.indrelid = to_regclass('users')
              AND c.relname = k.name
              AND COALESCE(pg_get_expr(i.indpred, i.indrelid), '') NOT LIKE '%deleted_at IS NULL%'
        ) THEN
            EXECUTE format('DROP INDEX %I.%I', users_schema, k.name);
        END IF;
        IF NOT EXISTS (
            SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
            WHERE i.indrelid = to_regclass('users') AND c.relname = k.name
        ) THEN
            EXECUTE k.def;
        END IF;
    END LOOP;

    EXECUTE format('DROP INDEX IF EXISTS %I.idx_users_tenant_email', users_schema);
END
$erp$;
