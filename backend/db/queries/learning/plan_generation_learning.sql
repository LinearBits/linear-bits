-- name: ListSessionProblemProgress :many
select problem_id, attempts, correct, streak, mastered,
       run_passed, run_passed_at, last_attempt_at
from public.problem_progress
where profile_id = sqlc.arg(profile_id)::uuid
  -- Arcade and memory-house rows share the table but are never session items;
  -- counted against the limit they pushed real problems out of the read.
  and problem_id not like 'dojo:%'
  and problem_id not like 'memory-house:%'
order by last_attempt_at desc nulls last
limit 4000;
