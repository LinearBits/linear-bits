-- name: CreateCanvas :one
-- The canvas API always mints room_code itself (it ignores a client's), so a
-- code stored here is the canvas's own and its Yjs document goes with it.
-- No row comes back once the owner already holds max_canvases canvases.
insert into crm_ops.collab_boards (tenant_id, owner_profile_id, board_kind, title, doc, room_code, room_code_minted)
select
  coalesce((select p.personal_tenant_id from public.profiles p where p.id = sqlc.arg(owner_profile_id)::uuid), kernel.system_tenant_id()),
  sqlc.arg(owner_profile_id)::uuid,
  'canvas',
  sqlc.arg(title)::text,
  sqlc.arg(doc)::jsonb,
  sqlc.narg(room_code)::text,
  sqlc.narg(room_code)::text is not null
where (
  select count(*) from crm_ops.collab_boards
  where owner_profile_id = sqlc.arg(owner_profile_id)::uuid
    and board_kind = 'canvas'
) < sqlc.arg(max_canvases)::bigint
returning id::text, updated_at;

-- name: GetCanvas :one
select
  id::text,
  owner_profile_id,
  room_code,
  title,
  doc,
  updated_at
from crm_ops.collab_boards
where id = sqlc.arg(id)::uuid
  and board_kind = 'canvas';

-- name: UpdateCanvas :one
update crm_ops.collab_boards
set doc = coalesce(sqlc.narg(doc)::jsonb, doc),
    title = coalesce(sqlc.narg(title), title),
    room_code = coalesce(sqlc.narg(room_code), room_code),
    updated_at = now()
where id = sqlc.arg(id)::uuid
  and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and board_kind = 'canvas'
returning updated_at;

-- name: ListCanvases :many
select id::text, title, room_code, updated_at, archived_at
from crm_ops.collab_boards
where owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and board_kind = 'canvas'
order by updated_at desc
limit 100;

-- name: SetCanvasArchived :one
update crm_ops.collab_boards
set archived_at = case when sqlc.arg(archived)::boolean then coalesce(archived_at, now()) else null end
where id = sqlc.arg(id)::uuid
  and owner_profile_id = sqlc.arg(owner_profile_id)::uuid
  and board_kind = 'canvas'
returning archived_at;
