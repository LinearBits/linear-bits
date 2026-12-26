-- Schema hygiene audit for a modular v2 database migrated with backend/db/migrations.
-- Run by scripts/db/db-schema-audit.sh; every query must return zero rows.
-- The rules enforce:
--   - 0 app tables in public (only public.schema_migrations bootstrap ledger)
--   - 0 cross-schema foreign keys
--   - PKs on every table, supporting indexes on every FK in non-ERP schemas (and non-tenant/company FKs in erp)
--   - FORCE RLS on all ERP tenant tables and billing RLS tables
--   - 0 invalid indexes, duplicate indexes, unvalidated constraints, or unsafe SECURITY DEFINER search_path.

\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

-- 0. Only public.schema_migrations may live in public (0 application tables in public).
select 'public_app_table ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and n.nspname = 'public'
  and c.relname <> 'schema_migrations'
order by 1;

-- 0b. Zero cross-schema foreign keys anywhere.
select 'cross_schema_fk ' || cn.nspname || '.' || cl.relname || ' (' || c.conname || ') -> ' || fn.nspname || '.' || fl.relname
from pg_constraint c
join pg_class cl on cl.oid = c.conrelid
join pg_namespace cn on cn.oid = cl.relnamespace
join pg_class fl on fl.oid = c.confrelid
join pg_namespace fn on fn.oid = fl.relnamespace
where c.contype = 'f'
  and cn.nspname <> fn.nspname
  and cn.nspname not like 'legacy\_%'
  and cn.nspname not like 'v1\_%'
  and cn.nspname not in ('legacy_cutover', 'v1_cutover')
order by 1;

-- 1. Every table has a primary key.
select 'no_primary_key ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast', 'legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
  and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p')
order by 1;

-- 2. Every foreign key (single-column or composite) in a modular business schema
--    has a supporting valid index (non-tenant/company single-col FKs checked in erp too).
with fk as (
  select c.conrelid, c.conname, c.conkey, array_length(c.conkey, 1) as n
  from pg_constraint c where c.contype = 'f'
), idx as (
  select i.indrelid,
         string_to_array(i.indkey::text, ' ')::int2[] as cols,
         i.indpred is not null as partial,
         pg_get_expr(i.indpred, i.indrelid) as pred,
         i.indexprs is not null as expr,
         i.indisvalid
  from pg_index i
)
select 'fk_without_index ' || n.nspname || '.' || t.relname || '.' ||
       (
         select string_agg(att.attname, ', ' order by k.ord)
         from unnest(fk.conkey) with ordinality as k(attnum, ord)
         join pg_attribute att on att.attrelid = fk.conrelid and att.attnum = k.attnum
       ) || ' (' || fk.conname || ')'
from fk
join pg_class t on t.oid = fk.conrelid
join pg_namespace n on n.oid = t.relnamespace
left join pg_attribute a1 on fk.n = 1 and a1.attrelid = fk.conrelid and a1.attnum = fk.conkey[1]
where fk.n >= 1
  and (
    n.nspname in ('identity', 'platform', 'billing', 'learn', 'jobs', 'collab', 'video')
    or (n.nspname = 'erp' and fk.n = 1 and a1.attname not in ('tenant_id', 'company_id'))
  )
  and not exists (
    select 1 from idx
    where idx.indrelid = fk.conrelid and idx.indisvalid and not idx.expr
      and idx.cols[1:fk.n] = fk.conkey[1:fk.n]
      and (not idx.partial or (fk.n = 1 and idx.pred = format('(%I IS NOT NULL)', a1.attname)))
  )
order by 1;

-- 3. Row-level security is consistent: a table with policies has RLS on, a
--    table with RLS on has at least one policy, every erp table carrying
--    tenant_id is protected, and erp/billing RLS tables enforce FORCE ROW LEVEL SECURITY.
select 'rls_without_policy ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and c.relrowsecurity
  and n.nspname not in ('legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
  and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
order by 1;

select 'policy_without_rls ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and not c.relrowsecurity
  and n.nspname not in ('legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
  and exists (select 1 from pg_policy p where p.polrelid = c.oid)
order by 1;

select 'tenant_table_without_rls ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and not c.relrowsecurity
  and n.nspname = 'erp'
  and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped)
order by 1;

select 'rls_not_forced ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and c.relrowsecurity and not c.relforcerowsecurity
  and n.nspname in ('erp', 'billing')
order by 1;

select 'rls_forced_without_enable ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and c.relforcerowsecurity and not c.relrowsecurity
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast', 'legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
order by 1;

-- 4. No invalid indexes and no two indexes with the same definition on one table.
select 'invalid_index ' || n.nspname || '.' || c.relname || '.' || idx.relname
from pg_index i
join pg_class c on c.oid = i.indrelid
join pg_class idx on idx.oid = i.indexrelid
join pg_namespace n on n.oid = c.relnamespace
where not i.indisvalid
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast', 'legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
order by 1;

select 'duplicate_index ' || array_to_string(array_agg(i.indexrelid::regclass::text order by i.indexrelid), ' = ')
from pg_index i
join pg_class c on c.oid = i.indrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast', 'legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
group by regexp_replace(pg_get_indexdef(i.indexrelid), '^CREATE (?:UNIQUE )?INDEX \S+ ON', 'CREATE INDEX ON')
having count(*) > 1
order by 1;

-- 4b. No NOT VALID constraints left unvalidated.
select 'unvalidated_constraint ' || n.nspname || '.' || c.relname || '.' || con.conname
from pg_constraint con
join pg_class c on c.oid = con.conrelid
join pg_namespace n on n.oid = c.relnamespace
where not con.convalidated
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast', 'legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
order by 1;

-- 5. SECURITY DEFINER functions pin search_path ending in pg_temp (CVE-2018-1058 class).
select 'security_definer_without_search_path ' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where p.prosecdef
  and n.nspname not in ('pg_catalog', 'information_schema', 'legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
  and not exists (
    select 1 from unnest(coalesce(p.proconfig, '{}')) cfg
    where cfg ~ '^search_path=.*pg_temp"?$'
  )
order by 1;

-- 5b. Non-trigger SECURITY DEFINER functions must revoke default PUBLIC EXECUTE.
select 'security_definer_public_execute ' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where p.prosecdef
  and p.prorettype <> 'trigger'::regtype
  and n.nspname not in ('pg_catalog', 'information_schema', 'legacy_cutover', 'v1_cutover')
  and n.nspname not like 'legacy\_%'
  and n.nspname not like 'v1\_%'
  and has_function_privilege('public', p.oid, 'EXECUTE')
order by 1;

-- 6. Regular views in active v2 schemas run with security_invoker=true so RLS applies to callers.
select 'view_without_security_invoker ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'v'
  and n.nspname in ('public', 'identity', 'platform', 'billing', 'learn', 'jobs', 'erp', 'collab', 'video')
  and not coalesce('security_invoker=true' = any(c.reloptions), false)
order by 1;

-- 7. Active v2 schemas must use timestamptz, never timestamp without time zone.
select 'timestamp_without_time_zone ' || c.table_schema || '.' || c.table_name || '.' || c.column_name
from information_schema.columns c
where c.table_schema in ('public', 'identity', 'platform', 'billing', 'learn', 'jobs', 'erp', 'collab', 'video')
  and c.data_type = 'timestamp without time zone'
order by 1;
