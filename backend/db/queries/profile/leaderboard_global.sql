-- name: LeaderboardGlobalAccounts :many
-- Global XP board, accounts only. Anonymous guest profiles are throwaway, so
-- ranking them lets one person farm the board from a fresh session each time.
select
  row_number() over (order by p.xp desc) as rank,
  p.id as profile_id,
  p.display_name,
  p.avatar_seed,
  p.level,
  p.xp
from public.profiles p
where not p.is_anonymous
order by p.xp desc
limit sqlc.arg(row_limit);

-- name: LeaderboardGlobal :many
select
  row_number() over (order by p.xp desc) as rank,
  p.id as profile_id,
  p.display_name,
  p.avatar_seed,
  p.level,
  p.xp
from public.profiles p
where not p.is_anonymous
order by p.xp desc
limit sqlc.arg(row_limit);

-- name: LeaderboardProfilesByIDs :many
select id, display_name, avatar_seed, level
from public.profiles
where id = any(sqlc.arg(ids)::uuid[]);
