-- name: ListAchievements :many
-- This is the ARCADE badge wall. 135_learning_xp_and_achievements.sql put a
-- `scope` column on the shared catalog and seeded twelve 'learning' badges into
-- it, so the filter is load-bearing: without it the arcade lists Learn badges it
-- can never award. Columns are spelled out rather than `select *` so adding a
-- column to the table cannot silently change this query's shape.
select id, title, description, icon, points, sort_order
from public.achievements
where scope = 'arcade'
order by sort_order;

-- name: UnlockedAchievementIDs :many
select achievement_id
from public.profile_achievements
where profile_id = sqlc.arg(profile_id)::uuid;

-- name: UnlockAchievement :exec
select public.unlock_achievement(sqlc.arg(profile_id)::uuid, sqlc.arg(achievement_id));
