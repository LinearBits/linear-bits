-- name: ListMemoryRoomOverrides :many
select *
from public.memory_room_overrides
order by item_id, coalesce(sort_order, 2147483647), room_id;

-- name: ListMemoryRoomOverridesForItem :many
select *
from public.memory_room_overrides
where item_id = sqlc.arg(item_id)
order by coalesce(sort_order, 2147483647), room_id;

-- name: ListMemoryRoomOverridesForItemForUpdate :many
-- Row-level lock used inside the PUT /api/admin/memory-rooms/{itemId}
-- transaction. There is nothing to lock for a room with no override row yet
-- (its first write is still a race), so callers additionally take a
-- pg_advisory_xact_lock keyed by item_id before running this query — mirrors
-- lockMemorySceneProblem in scene_retirements_repository.go.
select *
from public.memory_room_overrides
where item_id = sqlc.arg(item_id)
order by coalesce(sort_order, 2147483647), room_id
for update;

-- name: UpsertMemoryRoomOverride :one
-- `hidden` is derived from publish_status here rather than taken from the
-- caller, so the two can never be written out of step (the table's
-- memory_room_overrides_hidden_matches_status_check would reject that anyway).
-- status_changed_at only moves when the status actually changes: a reorder or
-- a default pin must not reset the review desk's clock.
insert into public.memory_room_overrides
  (item_id, room_id, publish_status, status_note, hidden, is_default, sort_order,
   version, updated_by_profile_id, updated_by_email)
values
  (sqlc.arg(item_id), sqlc.arg(room_id), sqlc.arg(publish_status), sqlc.arg(status_note),
   sqlc.arg(publish_status) <> 'published', sqlc.arg(is_default),
   sqlc.arg(sort_order), sqlc.arg(version), sqlc.arg(updated_by_profile_id)::uuid,
   sqlc.arg(updated_by_email))
on conflict (item_id, room_id) do update set
  publish_status = excluded.publish_status,
  status_note = excluded.status_note,
  status_changed_at = case
    when memory_room_overrides.publish_status is distinct from excluded.publish_status
      then now()
    else memory_room_overrides.status_changed_at
  end,
  hidden = excluded.hidden,
  is_default = excluded.is_default,
  sort_order = excluded.sort_order,
  version = excluded.version,
  updated_at = now(),
  updated_by_profile_id = excluded.updated_by_profile_id,
  updated_by_email = excluded.updated_by_email
returning *;

-- name: GetMemoryRoomOverrideForUpdate :one
-- Single-row lock for the per-room publish/review/unpublish transition, which
-- touches exactly one (item_id, room_id) instead of an item's whole gallery.
select *
from public.memory_room_overrides
where item_id = sqlc.arg(item_id) and room_id = sqlc.arg(room_id)
for update;

-- name: ClearMemoryRoomOverrideDefaults :exec
-- Clears is_default on every other row for the item so the caller can pin a
-- new default without tripping memory_room_overrides_one_default_per_item.
update public.memory_room_overrides
set is_default = false,
    version = version + 1,
    updated_at = now(),
    updated_by_profile_id = sqlc.arg(updated_by_profile_id)::uuid,
    updated_by_email = sqlc.arg(updated_by_email)
where item_id = sqlc.arg(item_id)
  and room_id != sqlc.arg(room_id)
  and is_default;

-- name: DeleteMemoryRoomOverridesForItem :exec
delete from public.memory_room_overrides where item_id = sqlc.arg(item_id);

-- name: ListMemoryRoomAnnotations :many
-- The learner-facing mirror: at most ONE row per (item_id, room_id).
-- Placements are keyed by plate revision, so a room can legitimately hold a row
-- per asset_key; the client indexes annotations by (itemId, roomId) alone, so
-- collapsing here is what keeps a superseded revision from silently winning the
-- map on the client. When the published inventory names the room's current
-- plate, only that plate's row may surface: an operator editing a superseded
-- revision must not put its dots back over the new painting. Rooms outside the
-- inventory fall back to the newest write.
select distinct on (a.item_id, a.room_id) *
from public.memory_room_annotations a
where not exists (
  select 1 from public.memory_room_assets cur
  where cur.item_id = a.item_id
    and cur.room_id = a.room_id
    and cur.asset_key <> a.asset_key
)
order by a.item_id, a.room_id, a.updated_at desc, a.asset_key;

-- name: ListAllMemoryRoomAnnotations :many
-- The admin read: every revision, including rows placed against plates that
-- have since been republished. An operator needs to see those — they are the
-- evidence that a re-render dropped a room's dots.
select *
from public.memory_room_annotations
order by item_id, room_id, updated_at desc;

-- name: ListMemoryRoomAnnotationsForRoomForUpdate :many
-- Row-level lock for the annotation write/clear transaction. There is nothing
-- to lock for a room with no row yet, so callers additionally take a
-- pg_advisory_xact_lock keyed by (item_id, room_id) first — same shape as
-- lockMemoryRoomOverrideItem, with its own key prefix so an annotation write
-- and a publish transition for the same item do not serialize against each
-- other for no reason.
select *
from public.memory_room_annotations
where item_id = sqlc.arg(item_id) and room_id = sqlc.arg(room_id)
order by asset_key
for update;

-- name: UpsertMemoryRoomAnnotation :one
insert into public.memory_room_annotations
  (item_id, room_id, asset_key, placements, spec_grammar, plate_aligned, note,
   version, updated_by_profile_id, updated_by_email)
values
  (sqlc.arg(item_id), sqlc.arg(room_id), sqlc.arg(asset_key),
   sqlc.arg(placements), sqlc.arg(spec_grammar), sqlc.arg(plate_aligned),
   sqlc.arg(note), sqlc.arg(version), sqlc.arg(updated_by_profile_id)::uuid,
   sqlc.arg(updated_by_email))
on conflict (item_id, room_id, asset_key) do update set
  placements = excluded.placements,
  spec_grammar = excluded.spec_grammar,
  plate_aligned = excluded.plate_aligned,
  note = excluded.note,
  version = excluded.version,
  updated_at = now(),
  updated_by_profile_id = excluded.updated_by_profile_id,
  updated_by_email = excluded.updated_by_email
returning *;

-- name: DeleteMemoryRoomAnnotationsForRoom :exec
-- Clears a room's dots outright rather than storing an empty placement array:
-- absence is already the "no authored placements" state every reader
-- understands, and it takes superseded plate revisions with it.
delete from public.memory_room_annotations
where item_id = sqlc.arg(item_id) and room_id = sqlc.arg(room_id);
