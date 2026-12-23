-- name: ResolvePlanTemplateItemMeta :many
select
  i.id,
  i.kind,
  coalesce(i.difficulty, '') as difficulty,
  coalesce(i.estimated_minutes, 15)::int as estimated_minutes,
  (
    i.archived_at is null
    and i.published_at is not null
    and (
      i.kind <> 'problem'
      or (i.problem_id is not null and p.id is not null and p.archived_at is null)
    )
  ) as resolved
from public.items i
left join public.problems p on p.id = i.problem_id
where i.id = any(sqlc.arg(ids)::text[]);
