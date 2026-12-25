-- Schema hygiene audit for a database migrated with backend/db/migrations.
-- Run by scripts/db/db-schema-audit.sh; every query must return zero rows.
-- The rules are the conventions in docs/DATABASE.md ("Conventions for new tables").
-- Schemas named legacy_* (the retired tree kept aside by a cutover, see
-- scripts/db-cutover) are not part of the unified schema and are skipped.

\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

-- 1. Every table has a primary key.
select 'no_primary_key ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname not like 'legacy\_%'
  and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'p')
order by 1;

-- 2. Every foreign key (single-column or composite) in a Pad-owned schema has a
--    supporting valid index: a non-partial index led by the constrained columns,
--    or a single-column partial index whose predicate is "col IS NOT NULL" (what
--    the planner needs for the parent-side delete/update check). ERP suite
--    tables keep their own gate (../linear-erp/backend/internal/quality/fk_index_gate_test.go).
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
  and n.nspname in ('public', 'linear_job', 'billing')
  and not exists (
    select 1 from idx
    where idx.indrelid = fk.conrelid and idx.indisvalid and not idx.expr
      and idx.cols[1:fk.n] = fk.conkey[1:fk.n]
      and (not idx.partial or (fk.n = 1 and idx.pred = format('(%I IS NOT NULL)', a1.attname)))
  )
order by 1;

-- 3. Row-level security is consistent: a table with policies has RLS on, a
--    table with RLS on has at least one policy, every suite/ml table that
--    carries tenant_id is protected, and suite/ml/billing RLS tables enforce
--    FORCE ROW LEVEL SECURITY so the table owner is bound too.
select 'rls_without_policy ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and c.relrowsecurity
  and not exists (select 1 from pg_policy p where p.polrelid = c.oid)
order by 1;

select 'policy_without_rls ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and not c.relrowsecurity
  and exists (select 1 from pg_policy p where p.polrelid = c.oid)
order by 1;

select 'tenant_table_without_rls ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and not c.relrowsecurity
  and n.nspname in ('kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'ml')
  and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped)
order by 1;

select 'rls_not_forced ' || n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and c.relrowsecurity and not c.relforcerowsecurity
  and n.nspname in ('kernel', 'commerce', 'supply', 'finance', 'people', 'crm_ops', 'analytics', 'automation', 'ml', 'billing')
order by 1;

-- 4. No invalid indexes and no two indexes with the same definition on one table.
select 'invalid_index ' || n.nspname || '.' || c.relname || '.' || idx.relname
from pg_index i
join pg_class c on c.oid = i.indrelid
join pg_class idx on idx.oid = i.indexrelid
join pg_namespace n on n.oid = c.relnamespace
where not i.indisvalid
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname not like 'legacy\_%'
order by 1;

select 'duplicate_index ' || array_to_string(array_agg(i.indexrelid::regclass::text order by i.indexrelid), ' = ')
from pg_index i
join pg_class c on c.oid = i.indrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname not like 'legacy\_%'
group by regexp_replace(pg_get_indexdef(i.indexrelid), '^CREATE (?:UNIQUE )?INDEX \S+ ON', 'CREATE INDEX ON')
having count(*) > 1
order by 1;

-- 4b. No NOT VALID constraints left unvalidated.
select 'unvalidated_constraint ' || n.nspname || '.' || c.relname || '.' || con.conname
from pg_constraint con
join pg_class c on c.oid = con.conrelid
join pg_namespace n on n.oid = c.relnamespace
where not con.convalidated
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname not like 'legacy\_%'
order by 1;

-- 5. SECURITY DEFINER functions pin search_path (CVE-2018-1058 class).
select 'security_definer_without_search_path ' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where p.prosecdef
  and n.nspname not in ('pg_catalog', 'information_schema')
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')
order by 1;

-- 6. Timestamps carry a time zone.
select 'timestamp_without_time_zone ' || table_schema || '.' || table_name || '.' || column_name
from information_schema.columns
where data_type = 'timestamp without time zone'
  and table_schema not in ('pg_catalog', 'information_schema') and table_schema not like 'legacy\_%'
order by 1;

-- 7. Nothing left of the retired runner.
select 'retired_helper_function public.' || p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('acquire_migration_lock', 'release_migration_lock', 'add_col_if_missing')
order by 1;
