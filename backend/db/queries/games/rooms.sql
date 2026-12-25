-- name: UpsertRoom :one
-- mode, capacity and is_public are null when the body omits them: a new room
-- takes the defaults, an existing one keeps its values (excluded.* would carry
-- the insert defaults, so the update reads the arguments themselves).
insert into learn.rooms (code, host_profile_id, title, game_id, mode, capacity, is_public, last_active_at)
values (
  sqlc.arg(code),
  sqlc.narg(host_profile_id)::uuid,
  nullif(sqlc.arg(title), ''),
  nullif(sqlc.arg(game_id), ''),
  coalesce(sqlc.narg(mode)::text, 'duel'),
  coalesce(sqlc.narg(capacity)::int, 2),
  coalesce(sqlc.narg(is_public)::bool, false),
  now()
)
on conflict (code) do update set
  host_profile_id = coalesce(excluded.host_profile_id, learn.rooms.host_profile_id),
  title = coalesce(excluded.title, learn.rooms.title),
  game_id = coalesce(excluded.game_id, learn.rooms.game_id),
  mode = coalesce(sqlc.narg(mode)::text, learn.rooms.mode),
  capacity = coalesce(sqlc.narg(capacity)::int, learn.rooms.capacity),
  is_public = coalesce(sqlc.narg(is_public)::bool, learn.rooms.is_public),
  last_active_at = now()
-- Host-only overwrite, enforced here so a concurrent claim of the same code
-- cannot slip between the handler's host check and this write.
where learn.rooms.host_profile_id is null
   or learn.rooms.host_profile_id = excluded.host_profile_id
returning *;

-- name: GetRoom :one
select *
from learn.rooms
where code = sqlc.arg(code);

-- name: ListPublicRooms :many
select *
from learn.rooms
where is_public = true
order by last_active_at desc
limit sqlc.arg(row_limit);

-- name: TouchRoom :exec
update learn.rooms
set last_active_at = now()
where code = sqlc.arg(code);
