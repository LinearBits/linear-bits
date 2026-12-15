-- name: ListPlanTemplates :many
select id, title, tagline, icon, accent, target_minutes, sort_order, is_free_set
from public.plan_templates
where published_at is not null and archived_at is null
order by sort_order asc, id asc;

-- name: FreeSetItemIDs :many
-- Ordered item ids of the curated free set (migration 164). Empty when no
-- template is marked, or the marked one is unpublished — both of which the
-- freeaccess service reads as "not configured", never as "lock everything".
select ti.item_id
from public.plan_template_items ti
join public.plan_templates t
  on t.id = ti.template_id
where t.is_free_set
  and t.published_at is not null
  and t.archived_at is null
order by ti.position asc, ti.item_id asc;

-- name: ListAllPlanTemplateItems :many
select ti.template_id, ti.item_id, ti.position, ti.id
from public.plan_template_items ti
join public.plan_templates t
  on t.id = ti.template_id and t.published_at is not null and t.archived_at is null
join public.items i
  on i.id = ti.item_id and i.archived_at is null and i.published_at is not null
left join public.problems p on p.id = i.problem_id
where i.kind <> 'problem'
   or (i.problem_id is not null and p.id is not null and p.archived_at is null)
order by ti.template_id, ti.position asc;

-- name: PlanTemplateStats :many
select
  ti.template_id,
  count(ti.item_id)::int as item_count,
  count(i.id) filter (
    where i.kind <> 'problem'
       or (i.problem_id is not null and p.id is not null and p.archived_at is null)
  )::int as resolved_count,
  coalesce(sum(case
    when i.id is not null and (
      i.kind <> 'problem'
      or (i.problem_id is not null and p.id is not null and p.archived_at is null)
    ) then coalesce(i.estimated_minutes, 15)
    else 0
  end), 0)::int as estimated_minutes,
  count(i.id) filter (
    where i.difficulty = 'Easy'
      and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
  )::int as easy_count,
  count(i.id) filter (
    where i.difficulty = 'Medium'
      and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
  )::int as medium_count,
  count(i.id) filter (
    where i.difficulty = 'Hard'
      and (i.kind <> 'problem' or (i.problem_id is not null and p.id is not null and p.archived_at is null))
  )::int as hard_count
from public.plan_template_items ti
left join public.items i
  on i.id = ti.item_id and i.archived_at is null and i.published_at is not null
left join public.problems p on p.id = i.problem_id
group by ti.template_id;
