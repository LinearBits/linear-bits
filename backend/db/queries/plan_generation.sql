-- name: ListSessionCandidateItems :many
-- Mirrors the public catalog's visibility (ContentCourses / ContentTopics): a
-- live problem-kind item under a live topic and course. Course pre-filtering is
-- intentionally left to the caller passing course_ids; the generator passes nil
-- and lets the pure algorithm apply focus + focus-relaxation over the full pool.
select
  i.id, coalesce(i.problem_id, '') as problem_id, i.course_id,
  coalesce(i.topic_id, '') as topic_id,
  coalesce(i.difficulty, 'Medium') as difficulty,
  coalesce(i.estimated_minutes, 0) as estimated_minutes,
  coalesce(i.skill_ids, '{}'::text[]) as skill_ids,
  i.prereqs
from public.items i
join public.problems p on p.id = i.problem_id and p.archived_at is null
join public.topics t on t.id = i.topic_id and t.archived_at is null
join public.courses c on c.id = i.course_id and c.archived_at is null
where i.kind = 'problem' and i.archived_at is null and i.published_at is not null
  and i.topic_id is not null
  and (sqlc.narg(course_ids)::text[] is null or i.course_id = any (sqlc.narg(course_ids)::text[]))
order by i.course_id, i.topic_id, i.sort_order, i.id;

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
