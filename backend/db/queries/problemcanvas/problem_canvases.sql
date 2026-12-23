-- Built-in study canvases (migration 321): one opaque Yjs document per learner
-- per catalog problem. Owner-scoped by profile_id on every statement. There is
-- no delete: a reset is an upsert of a fresh document with reset = true.

-- name: ListProblemCanvases :many
select item_id, updated_at, reset_at
from public.problem_canvases
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc, item_id
limit sqlc.arg(max_rows)::int;

-- name: GetProblemCanvas :one
select item_id, doc, updated_at, reset_at
from public.problem_canvases
where profile_id = sqlc.arg(profile_id)::uuid and item_id = sqlc.arg(item_id);

-- name: CountProblemCanvases :one
select count(*)::bigint
from public.problem_canvases
where profile_id = sqlc.arg(profile_id)::uuid;

-- name: UpsertProblemCanvas :one
insert into public.problem_canvases as pc (profile_id, item_id, doc, reset_at)
select
  sqlc.arg(profile_id)::uuid,
  sqlc.arg(item_id)::text,
  sqlc.arg(doc)::bytea,
  case when sqlc.arg(reset)::boolean then now() end
where (
  exists (
    select 1 from public.problem_canvases
    where profile_id = sqlc.arg(profile_id)::uuid and item_id = sqlc.arg(item_id)::text
  )
  or (
    select count(*) from public.problem_canvases
    where profile_id = sqlc.arg(profile_id)::uuid
  ) < sqlc.arg(max_canvases)::bigint
)
on conflict (profile_id, item_id) do update set
  doc = excluded.doc,
  updated_at = greatest(now(), pc.updated_at + interval '1 microsecond'),
  reset_at = case when sqlc.arg(reset)::boolean then now() else pc.reset_at end
where not sqlc.arg(check_base)::boolean
  or pc.updated_at = sqlc.narg(base_updated_at)::timestamptz
returning updated_at, reset_at;

-- name: ProblemCanvasUpdatedAt :one
select pc.updated_at
from public.problem_canvases pc
where pc.profile_id = sqlc.arg(profile_id)::uuid and pc.item_id = sqlc.arg(item_id)::text;
