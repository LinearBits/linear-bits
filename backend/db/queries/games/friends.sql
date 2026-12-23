-- name: ListFriends :many
-- The caller's own rows (friends and requests they sent) plus the pending
-- requests addressed to them, which they must see to accept or decline.
select f.profile_id, f.friend_profile_id, f.status, f.created_at,
  (f.profile_id <> sqlc.arg(profile_id)::uuid)::bool as incoming
from public.friends f
where f.profile_id = sqlc.arg(profile_id)::uuid
   or (f.friend_profile_id = sqlc.arg(profile_id)::uuid and f.status = 'pending')
order by f.created_at desc
limit 1000;

-- name: CountRecentFriendRequests :one
-- Requests one profile sent in the last day, for the per-requester cap.
select count(*)::int
from public.friends
where profile_id = sqlc.arg(profile_id)::uuid
  and status = 'pending'
  and created_at > now() - interval '1 day';

-- name: AddFriend :exec
insert into public.friends (profile_id, friend_profile_id, status)
values (sqlc.arg(profile_id)::uuid, sqlc.arg(friend_profile_id)::uuid, sqlc.arg(status))
on conflict (profile_id, friend_profile_id) do update set status = excluded.status
-- A repeated request must never downgrade an accepted friendship to pending.
where public.friends.status <> 'accepted';
