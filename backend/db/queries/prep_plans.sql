-- name: ListPrepPlanSummaries :many
select
  p.id::text as id,
  p.title,
  p.origin,
  p.source_template_id,
  p.updated_at,
  p.archived_at,
  count(i.item_id)::int as item_count,
  count(i.item_id) filter (where i.completed = true)::int as completed_count,
  coalesce(array_agg(i.item_id order by i.position, i.item_id) filter (where i.item_id is not null), '{}'::text[])::text[] as item_ids
from public.prep_plans p
left join public.prep_plan_items i on i.plan_id = p.id
where p.owner_profile_id = sqlc.arg(owner_profile_id)::uuid
group by p.id, p.title, p.origin, p.source_template_id, p.updated_at, p.archived_at
-- Working plans first: archived ones must never push them past the cap.
order by (p.archived_at is not null), p.created_at desc
limit 200;

-- name: ListFullPrepPlans :many
select
  p.id::text as id,
  p.owner_profile_id::text as owner_profile_id,
  p.title,
  p.notes,
  p.origin,
  p.source_template_id,
  p.generation_params,
  p.created_at,
  p.updated_at,
  p.archived_at,
  coalesce(
    json_agg(
      json_build_object(
        'itemId', i.item_id,
        'position', i.position,
        'completed', i.completed
      ) order by i.position, i.item_id
    ) filter (where i.item_id is not null),
    '[]'::json
  )::jsonb as items
from public.prep_plans p
left join public.prep_plan_items i on i.plan_id = p.id
where p.owner_profile_id = sqlc.arg(owner_profile_id)::uuid
group by
  p.id, p.owner_profile_id, p.title, p.notes, p.origin,
  p.source_template_id, p.generation_params, p.created_at, p.updated_at, p.archived_at
-- Working plans first: archived ones must never push them past the cap.
order by (p.archived_at is not null), p.created_at desc
limit 200;

-- name: CreatePrepPlan :one
insert into public.prep_plans (owner_profile_id, title, origin, source_template_id, generation_params)
values (
  sqlc.arg(owner_profile_id)::uuid,
  sqlc.arg(title),
  sqlc.arg(origin),
  sqlc.narg(source_template_id),
  sqlc.narg(generation_params)::jsonb
)
returning
  id::text,
  owner_profile_id::text,
  title,
  notes,
  origin,
  source_template_id,
  generation_params,
  created_at,
  updated_at;

-- name: GetPrepPlanHeader :one
select
  id::text,
  owner_profile_id::text,
  title,
  notes,
  origin,
  source_template_id,
  generation_params,
  created_at,
  updated_at,
  archived_at
from public.prep_plans
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid;

-- name: ListPrepPlanItems :many
select item_id, position, completed
from public.prep_plan_items
where plan_id = sqlc.arg(plan_id)::uuid
order by position asc
limit 1000;

-- name: UpdatePrepPlanMeta :one
update public.prep_plans
set
  title = coalesce(sqlc.narg(title), title),
  notes = coalesce(sqlc.narg(notes), notes),
  updated_at = now()
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
returning
  id::text,
  owner_profile_id::text,
  title,
  notes,
  origin,
  source_template_id,
  generation_params,
  created_at,
  updated_at,
  archived_at;

-- name: DeletePrepPlanItems :exec
delete from public.prep_plan_items
where plan_id = sqlc.arg(plan_id)::uuid;

-- name: InsertPrepPlanItem :exec
insert into public.prep_plan_items (plan_id, item_id, position, completed)
values (sqlc.arg(plan_id)::uuid, sqlc.arg(item_id), sqlc.arg(position), sqlc.arg(completed));

-- name: InsertPrepPlanItems :exec
insert into public.prep_plan_items (plan_id, item_id, position, completed)
select
  sqlc.arg(plan_id)::uuid,
  item_id,
  position,
  completed
from (
  select
    unnest(sqlc.arg(item_ids)::text[]) as item_id,
    unnest(sqlc.arg(positions)::int[]) as position,
    unnest(sqlc.arg(completed)::bool[]) as completed
) t;

-- name: DeletePrepPlan :execrows
delete from public.prep_plans
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid;

-- name: SetPrepPlanArchived :one
-- Archiving is a tidy flag, so it leaves updated_at alone: a restored plan
-- returns to the list where it was.
update public.prep_plans
set archived_at = case when sqlc.arg(archived)::boolean then coalesce(archived_at, now()) else null end
where id = sqlc.arg(id)::uuid and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
returning archived_at;
