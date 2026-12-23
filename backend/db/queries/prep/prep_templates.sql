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

-- name: ListAllPlanTemplateItemRefs :many
select
  ti.template_id,
  ti.item_id,
  ti.position,
  ti.id,
  (t.id is not null and t.published_at is not null and t.archived_at is null) as template_published
from public.plan_template_items ti
left join public.plan_templates t on t.id = ti.template_id
order by ti.template_id, ti.position asc;
