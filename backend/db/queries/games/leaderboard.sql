-- LeaderboardGameRows and LeaderboardRecentRows remain; GlobalLearnerScores
-- lives in domains/learning/learning (owner of learn.learner_profiles).

-- name: LeaderboardGameRows :many
select
  row_number() over (order by gs.mmr desc, gs.wins desc) as rank,
  gs.profile_id,
  gs.mmr,
  gs.wins,
  gs.losses,
  gs.matches_played
from learn.game_stats gs
where gs.game_id = sqlc.arg(game)
order by gs.mmr desc, gs.wins desc
limit sqlc.arg(row_limit);

-- name: LeaderboardRecentRows :many
select
  row_number() over (order by count(*) desc) as rank,
  mp.profile_id,
  count(*) as wins
from learn.match_participants mp
join learn.matches m on m.id = mp.match_id
where mp.placement = 1
  and m.ended_at >= sqlc.arg(since)
  and (sqlc.narg(game)::text is null or m.game_id = sqlc.narg(game)::text)
group by mp.profile_id
order by wins desc
limit sqlc.arg(row_limit);
