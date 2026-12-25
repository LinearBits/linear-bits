-- name: LeaderboardProfilesByIDs :many
select id, display_name, avatar_seed, is_anonymous
from identity.users
where id = any(sqlc.arg(ids)::uuid[]);
