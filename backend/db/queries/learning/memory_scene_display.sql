-- name: ListMemorySceneDisplayForProblem :many
select *
from public.memory_scene_display
where problem_id = sqlc.arg(problem_id)
order by coalesce(sort_order, 2147483647), scene_id;

-- name: ListMemorySceneDisplayForProblemForUpdate :many
-- Row-level lock used inside the order/set-default transactions. Callers also
-- take lockMemorySceneProblem's advisory lock first — there is nothing to
-- lock here for a scene with no display row yet, and that lock already
-- serializes every other memory-scene admin write (content, retire/restore)
-- for the same problem.
select *
from public.memory_scene_display
where problem_id = sqlc.arg(problem_id)
order by coalesce(sort_order, 2147483647), scene_id
for update;

-- name: UpsertMemorySceneDisplay :one
insert into public.memory_scene_display
  (topic_id, problem_id, scene_id, sort_order, is_default, version,
   updated_by_profile_id, updated_by_email)
values
  (sqlc.arg(topic_id), sqlc.arg(problem_id), sqlc.arg(scene_id), sqlc.arg(sort_order),
   sqlc.arg(is_default), sqlc.arg(version), sqlc.arg(updated_by_profile_id)::uuid,
   sqlc.arg(updated_by_email))
on conflict (problem_id, scene_id) do update set
  sort_order = excluded.sort_order,
  is_default = excluded.is_default,
  version = excluded.version,
  updated_at = now(),
  updated_by_profile_id = excluded.updated_by_profile_id,
  updated_by_email = excluded.updated_by_email
returning *;

-- name: ClearMemorySceneDefault :exec
update public.memory_scene_display
set is_default = false,
    version = version + 1,
    updated_at = now(),
    updated_by_profile_id = sqlc.arg(updated_by_profile_id)::uuid,
    updated_by_email = sqlc.arg(updated_by_email)
where problem_id = sqlc.arg(problem_id)
  and scene_id != sqlc.arg(scene_id)
  and is_default;
