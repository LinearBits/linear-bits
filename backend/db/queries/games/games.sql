-- name: ListActiveGames :many
select id, title, sort_order, active, created_at
from learn.games
where active = true
order by sort_order, id;

-- name: CountRecentMatchResults :one
-- Results that rated one profile in the last day. Only the submitter's own
-- participant row keeps its profile_id, so this is the caller's accepted
-- submissions, counted in the table so the cap holds across API replicas.
select count(*)::int
from learn.match_participants
where profile_id = sqlc.arg(profile_id)::uuid
  and created_at > now() - interval '1 day';

-- name: GetGameByID :one
select id, title, sort_order, active, created_at
from learn.games
where id = sqlc.arg(game_id)::text;

-- name: AchievementEvidence :one
-- Recorded evidence the server grades achievement earn rules against; every
-- count comes from a row the caller could not write on its own behalf.
select
  (
    select count(*) from learn.rooms r
    where r.host_profile_id = sqlc.arg(profile_id)::uuid
  ) as rooms_hosted,
  (
    select count(*) from learn.daily_challenge_scores d
    where d.profile_id = sqlc.arg(profile_id)::uuid
  ) as daily_entries,
  (
    select count(*) from learn.friends f
    where (f.profile_id = sqlc.arg(profile_id)::uuid or f.friend_profile_id = sqlc.arg(profile_id)::uuid)
      and f.status = 'accepted'
  ) as accepted_friends;

-- name: AcceptFriendRequest :execrows
-- Only the addressee of a pending request may accept it.
update learn.friends
set status = 'accepted'
where profile_id = sqlc.arg(requester_id)::uuid
  and friend_profile_id = sqlc.arg(profile_id)::uuid
  and status = 'pending';

-- name: DeclineFriendRequest :execrows
delete from learn.friends
where profile_id = sqlc.arg(requester_id)::uuid
  and friend_profile_id = sqlc.arg(profile_id)::uuid
  and status = 'pending';

-- name: GetDailyChallenge :one
-- Read-only lookup. get_or_create_daily_challenge inserts, so unauthenticated
-- callers must never reach it with a caller-supplied date.
select *
from learn.daily_challenges
where challenge_date = sqlc.arg(challenge_date)::date;

-- name: StartDailyAttempt :exec
insert into learn.daily_challenge_attempts (nonce, profile_id, challenge_date)
values (sqlc.arg(nonce), sqlc.arg(profile_id)::uuid, sqlc.arg(challenge_date)::date);

-- name: DailyAttemptByNonce :one
select nonce, profile_id, challenge_date, consumed_at
from learn.daily_challenge_attempts
where nonce = sqlc.arg(nonce);

-- name: ConsumeDailyAttempt :execrows
-- Single use: a second submission for the same ticket updates zero rows.
update learn.daily_challenge_attempts
set consumed_at = now()
where nonce = sqlc.arg(nonce)
  and profile_id = sqlc.arg(profile_id)::uuid
  and consumed_at is null;
