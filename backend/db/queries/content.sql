-- Public catalog reads (exclude archived) + admin reads (include archived)
-- + admin CRUD / archive mutations for courses, topics, items, problems, questions.

-- ============================================================
-- Public catalog (archived_at is null)
-- ============================================================

-- name: ContentCourses :many
select
  c.id,
  c.title,
  coalesce(c.summary, '') as summary,
  coalesce(c.icon, '') as icon,
  c."group",
  c.family,
  c.sort_order,
  (c.archived_at is not null)::boolean as archived,
  coalesce(pc.problem_count, 0)::int as problem_count
from public.courses c
left join (
  select i.course_id, count(*)::int as problem_count
  from public.items i
  join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
  join public.problems p on p.id = i.problem_id and p.archived_at is null
  where i.kind = 'problem'
    and i.archived_at is null
    and i.published_at is not null
  group by i.course_id
) pc on pc.course_id = c.id
where c.archived_at is null
  and exists (
    select 1
    from public.items i
    join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
    left join public.problems p on p.id = i.problem_id
    where i.course_id = c.id
      and i.archived_at is null
      and i.published_at is not null
      and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))
  )
order by c.sort_order, c.id;

-- name: ContentTopics :many
select
  t.id, t.course_id, t.title,
  coalesce(t.summary, '') as summary,
  t.sort_order,
  (t.archived_at is not null)::boolean as archived
from public.topics t
join public.courses c on c.id = t.course_id and c.archived_at is null
where t.archived_at is null
  and exists (
    select 1
    from public.items i
    left join public.problems p on p.id = i.problem_id
    where i.topic_id = t.id
      and i.course_id = t.course_id
      and i.archived_at is null
      and i.published_at is not null
      and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))
  )
order by t.course_id, t.sort_order, t.id;

-- name: ContentItems :many
-- lesson_body is intentionally omitted — lazy-load via PublicContentItemByID / GET /api/content/items/{id}.
select
  i.id,
  i.course_id,
  i.topic_id,
  i.kind,
  i.problem_id,
  coalesce(i.title, '') as title,
  coalesce(i.summary, '') as summary,
  i.difficulty,
  i.estimated_minutes,
  i.prereqs,
  coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) as curriculum_role,
  coalesce(i.required_for_completion, coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) in ('core', 'assessment')) as required_for_completion,
  coalesce(i.skill_ids, '{}'::text[]) as skill_ids,
  coalesce(i.learning_objectives, '{}'::text[]) as learning_objectives,
  i.content_version,
  i.pass_pct,
  (i.published_at is not null)::boolean as published,
  i.published_at,
  i.sort_order,
  ''::text as svg,
  coalesce(i.icon, '') as icon,
  coalesce(p.plugin_id, i.problem_id, '') as plugin_id,
  (i.archived_at is not null)::boolean as archived
from public.items i
join public.courses c on c.id = i.course_id and c.archived_at is null
join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
left join public.problems p on p.id = i.problem_id
where i.archived_at is null
  and i.published_at is not null
  and (
    i.kind <> 'problem'
    or (
      i.problem_id is not null
      and p.id is not null
      and p.archived_at is null
    )
  )
order by i.topic_id, i.sort_order, i.id;

-- name: PublicContentItemByID :one
-- Public per-item read including lesson_body (lazy-loaded by the lesson surface).
select
  i.id, i.course_id, i.topic_id, i.kind, i.problem_id,
  coalesce(i.title, '') as title, coalesce(i.summary, '') as summary,
  i.difficulty, i.estimated_minutes, i.prereqs,
  coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) as curriculum_role,
  coalesce(i.required_for_completion, coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) in ('core', 'assessment')) as required_for_completion,
  coalesce(i.skill_ids, '{}'::text[]) as skill_ids,
  coalesce(i.learning_objectives, '{}'::text[]) as learning_objectives,
  i.content_version,
  i.pass_pct,
  (i.published_at is not null)::boolean as published,
  i.published_at,
  i.sort_order,
  coalesce(i.svg, '') as svg, coalesce(i.icon, '') as icon,
  i.lesson_body, (i.archived_at is not null)::boolean as archived
from public.items i
join public.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join public.topics t
  on t.id = i.topic_id
 and t.course_id = i.course_id
left join public.problems p
  on p.id = i.problem_id
where i.id = sqlc.arg(id)
  and i.archived_at is null
  and i.published_at is not null
  and (
    i.topic_id is null
    or (t.id is not null and t.archived_at is null)
  )
  and (
    i.kind <> 'problem'
    or (
      i.problem_id is not null
      and p.id is not null
      and p.archived_at is null
    )
  );

-- name: ContentProblemByID :one
select
  p.id,
  p.title,
  p.difficulty,
  coalesce(p.summary, '') as summary,
  coalesce(p.pattern, '') as pattern,
  coalesce(p.visual, '') as visual,
  coalesce(p.time_complexity, '') as time_complexity,
  coalesce(p.space_complexity, '') as space_complexity,
  coalesce(p.source_url, '') as source_url,
  coalesce(p.narrative, '') as narrative,
  coalesce(p.region_id, '') as region_id,
  coalesce(r.title, '') as region_title,
  coalesce(p.svg, '') as svg,
  coalesce(p.icon, '') as icon,
  coalesce(p.plugin_id, p.id) as plugin_id,
  coalesce(p.gist, '') as gist,
  p.extra,
  (p.archived_at is not null)::boolean as archived
from public.problems p
left join public.story_regions r on r.id = p.region_id
where p.id = sqlc.arg(id)
  and p.archived_at is null
  and exists (
    select 1
    from public.items i
    join public.courses c
      on c.id = i.course_id
     and c.archived_at is null
    left join public.topics t
      on t.id = i.topic_id
     and t.course_id = i.course_id
     and t.archived_at is null
    where i.problem_id = p.id
      and i.archived_at is null
      and i.published_at is not null
      and (i.topic_id is null or t.id is not null)
  );

-- name: ContentProblemTags :many
select tag_id
from public.problem_tags
where problem_id = sqlc.arg(problem_id)
order by tag_id;

-- name: ContentProblemStatementByID :one
-- Statement columns only. svg and extra are TOAST-sized and the opening
-- client does not render them; the full problem read still loads both.
select
  p.id,
  p.title,
  p.difficulty,
  coalesce(p.summary, '') as summary,
  coalesce(p.pattern, '') as pattern,
  coalesce(p.visual, '') as visual,
  coalesce(p.time_complexity, '') as time_complexity,
  coalesce(p.space_complexity, '') as space_complexity,
  coalesce(p.source_url, '') as source_url,
  coalesce(p.narrative, '') as narrative,
  coalesce(p.region_id, '') as region_id,
  coalesce(r.title, '') as region_title,
  coalesce(p.icon, '') as icon,
  coalesce(p.plugin_id, p.id) as plugin_id,
  coalesce(p.gist, '') as gist,
  (p.archived_at is not null)::boolean as archived
from public.problems p
left join public.story_regions r on r.id = p.region_id
where p.id = sqlc.arg(id)
  and p.archived_at is null
  and exists (
    select 1
    from public.items i
    join public.courses c
      on c.id = i.course_id
     and c.archived_at is null
    left join public.topics t
      on t.id = i.topic_id
     and t.course_id = i.course_id
     and t.archived_at is null
    where i.problem_id = p.id
      and i.archived_at is null
      and i.published_at is not null
      and (i.topic_id is null or t.id is not null)
  );

-- name: ContentProblemSolutions :many
select id::text as id, language, file, code, is_primary, sort_order,
  coalesce(method_summary, '') as method_summary,
  coalesce(method_time_complexity, '') as method_time_complexity,
  coalesce(method_space_complexity, '') as method_space_complexity,
  coalesce(approach_id, '') as approach_id,
  coalesce(approach_label, '') as approach_label
from public.solutions
where problem_id = sqlc.arg(problem_id)
order by is_primary desc, language, sort_order;

-- name: ContentProblemQuizQuestions :many
select
  id,
  prompt,
  coalesce(explain, '') as explain,
  sort_order,
  (archived_at is not null)::boolean as archived,
  coalesce(difficulty, '') as difficulty
from public.quiz_questions
where problem_id = sqlc.arg(problem_id)
  and archived_at is null
order by sort_order, id;

-- name: ContentProblemQuizChoices :many
select ch.id, ch.question_id, ch.label, ch.is_correct, ch.sort_order
from public.quiz_choices ch
join public.quiz_questions q on q.id = ch.question_id
where q.problem_id = sqlc.arg(problem_id)
  and q.archived_at is null
order by ch.question_id, ch.sort_order;

-- name: AdminContentProblemQuizChoices :many
select ch.id, ch.question_id, ch.label, ch.is_correct, ch.sort_order
from public.quiz_choices ch
join public.quiz_questions q on q.id = ch.question_id
where q.problem_id = sqlc.arg(problem_id)
order by ch.question_id, ch.sort_order;

-- ============================================================
-- Admin catalog (include archived)
-- ============================================================

-- name: AdminContentCourses :many
select
  c.id,
  c.title,
  coalesce(c.summary, '') as summary,
  coalesce(c.icon, '') as icon,
  c."group",
  c.family,
  c.sort_order,
  (c.archived_at is not null)::boolean as archived,
  coalesce(pc.problem_count, 0)::int as problem_count
from public.courses c
left join (
  select i.course_id, count(*)::int as problem_count
  from public.items i
  where i.kind = 'problem'
  group by i.course_id
) pc on pc.course_id = c.id
order by c.sort_order, c.id;

-- name: AdminContentTopics :many
select
  id, course_id, title,
  coalesce(summary, '') as summary,
  sort_order,
  (archived_at is not null)::boolean as archived
from public.topics
order by course_id, sort_order, id;

-- name: AdminContentItems :many
select
  i.id,
  i.course_id,
  i.topic_id,
  i.kind,
  i.problem_id,
  coalesce(i.title, '') as title,
  coalesce(i.summary, '') as summary,
  i.difficulty,
  i.estimated_minutes,
  i.prereqs,
  coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) as curriculum_role,
  coalesce(i.required_for_completion, coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) in ('core', 'assessment')) as required_for_completion,
  coalesce(i.skill_ids, '{}'::text[]) as skill_ids,
  coalesce(i.learning_objectives, '{}'::text[]) as learning_objectives,
  i.content_version,
  i.pass_pct,
  (i.published_at is not null)::boolean as published,
  i.published_at,
  i.sort_order,
  coalesce(i.svg, '') as svg,
  coalesce(i.icon, '') as icon,
  coalesce(p.plugin_id, i.problem_id, '') as plugin_id,
  -- lesson_body omitted: lazy-load via AdminContentItemByID / GET item.
  (i.archived_at is not null)::boolean as archived
from public.items i
left join public.problems p on p.id = i.problem_id
order by i.topic_id, i.sort_order, i.id;

-- name: AdminContentItemByID :one
-- The per-item companion AdminContentItems' own comment names: lesson_body is
-- large and rarely needed by the catalog tree, so the list omits it and the
-- editor is supposed to lazy-load it here before it lets an operator save.
select
  i.id,
  i.course_id,
  i.topic_id,
  i.kind,
  i.problem_id,
  coalesce(i.title, '') as title,
  coalesce(i.summary, '') as summary,
  i.difficulty,
  i.estimated_minutes,
  i.prereqs,
  coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) as curriculum_role,
  coalesce(i.required_for_completion, coalesce(i.curriculum_role, case
    when i.kind = 'reading' then 'core'
    when i.kind = 'quiz' then 'assessment'
    when i.kind = 'problem' and coalesce(i.topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) in ('core', 'assessment')) as required_for_completion,
  coalesce(i.skill_ids, '{}'::text[]) as skill_ids,
  coalesce(i.learning_objectives, '{}'::text[]) as learning_objectives,
  i.content_version,
  i.pass_pct,
  (i.published_at is not null)::boolean as published,
  i.published_at,
  i.sort_order,
  coalesce(i.svg, '') as svg,
  coalesce(i.icon, '') as icon,
  coalesce(p.plugin_id, i.problem_id, '') as plugin_id,
  i.lesson_body,
  (i.archived_at is not null)::boolean as archived
from public.items i
left join public.problems p on p.id = i.problem_id
where i.id = sqlc.arg(id);

-- name: AdminContentProblemByID :one
select
  p.id,
  p.title,
  p.difficulty,
  coalesce(p.summary, '') as summary,
  coalesce(p.pattern, '') as pattern,
  coalesce(p.visual, '') as visual,
  coalesce(p.time_complexity, '') as time_complexity,
  coalesce(p.space_complexity, '') as space_complexity,
  coalesce(p.source_url, '') as source_url,
  coalesce(p.narrative, '') as narrative,
  coalesce(p.region_id, '') as region_id,
  coalesce(r.title, '') as region_title,
  coalesce(p.svg, '') as svg,
  coalesce(p.icon, '') as icon,
  coalesce(p.plugin_id, p.id) as plugin_id,
  p.extra,
  (p.archived_at is not null)::boolean as archived
from public.problems p
left join public.story_regions r on r.id = p.region_id
where p.id = sqlc.arg(id);

-- name: AdminContentProblemQuizQuestions :many
select
  id,
  prompt,
  coalesce(explain, '') as explain,
  sort_order,
  (archived_at is not null)::boolean as archived,
  coalesce(difficulty, '') as difficulty
from public.quiz_questions
where problem_id = sqlc.arg(problem_id)
order by sort_order, id;

-- ============================================================
-- Courses CRUD
-- ============================================================

-- name: UpsertCourse :one
insert into public.courses (id, title, summary, icon, "group", family, sort_order)
values (
  sqlc.arg(id),
  sqlc.arg(title),
  sqlc.narg(summary),
  sqlc.narg(icon),
  coalesce(sqlc.narg(group_name), 'curated'),
  coalesce(sqlc.narg(family), 'Other'),
  coalesce(sqlc.narg(sort_order), 0)
)
on conflict (id) do update set
  title = excluded.title,
  summary = excluded.summary,
  icon = excluded.icon,
  "group" = excluded."group",
  family = excluded.family,
  sort_order = excluded.sort_order,
  updated_at = now()
returning
  id, title, coalesce(summary, '') as summary, coalesce(icon, '') as icon,
  "group", family, sort_order, (archived_at is not null)::boolean as archived;

-- name: UpdateCourse :one
update public.courses
set
  title = coalesce(sqlc.narg(title), title),
  summary = coalesce(sqlc.narg(summary), summary),
  icon = coalesce(sqlc.narg(icon), icon),
  "group" = coalesce(sqlc.narg(group_name), "group"),
  family = coalesce(sqlc.narg(family), family),
  sort_order = coalesce(sqlc.narg(sort_order), sort_order),
  updated_at = now()
where id = sqlc.arg(id)
returning
  id, title, coalesce(summary, '') as summary, coalesce(icon, '') as icon,
  "group", family, sort_order, (archived_at is not null)::boolean as archived;

-- name: ArchiveCourse :execrows
update public.courses set archived_at = now(), updated_at = now()
where id = sqlc.arg(id) and archived_at is null;

-- name: ArchiveTopicsByCourse :execrows
update public.topics set archived_at = now()
where course_id = sqlc.arg(course_id) and archived_at is null;

-- name: ArchiveItemsByCourse :execrows
-- Rows are locked in global id order (collate "C"), the order every
-- multi-item writer uses, so this cannot deadlock against a publish.
update public.items set archived_at = now(), updated_at = now()
where id in (
  select l.id from public.items l
  where l.course_id = sqlc.arg(course_id) and l.archived_at is null
  order by l.id collate "C"
  for update
);

-- name: UnarchiveCourse :execrows
update public.courses set archived_at = null, updated_at = now()
where id = sqlc.arg(id) and archived_at is not null;

-- name: DeleteCourse :execrows
delete from public.courses where id = sqlc.arg(id);

-- ============================================================
-- Topics CRUD
-- ============================================================

-- name: UpsertTopic :one
insert into public.topics (id, course_id, title, summary, sort_order)
values (
  sqlc.arg(id),
  sqlc.arg(course_id),
  sqlc.arg(title),
  sqlc.narg(summary),
  coalesce(sqlc.narg(sort_order), 0)
)
on conflict (id) do update set
  course_id = excluded.course_id,
  title = excluded.title,
  summary = excluded.summary,
  sort_order = excluded.sort_order
returning
  id, course_id, title, coalesce(summary, '') as summary, sort_order,
  (archived_at is not null)::boolean as archived;

-- name: UpdateTopic :one
update public.topics
set
  title = coalesce(sqlc.narg(title), title),
  summary = coalesce(sqlc.narg(summary), summary),
  sort_order = coalesce(sqlc.narg(sort_order), sort_order),
  course_id = coalesce(sqlc.narg(course_id), course_id)
where id = sqlc.arg(id)
returning
  id, course_id, title, coalesce(summary, '') as summary, sort_order,
  (archived_at is not null)::boolean as archived;

-- name: ArchiveTopic :execrows
update public.topics set archived_at = now()
where id = sqlc.arg(id) and archived_at is null;

-- name: ArchiveItemsByTopic :execrows
-- Rows are locked in global id order (collate "C"), the order every
-- multi-item writer uses, so this cannot deadlock against a publish.
update public.items set archived_at = now(), updated_at = now()
where id in (
  select l.id from public.items l
  where l.topic_id = sqlc.arg(topic_id) and l.archived_at is null
  order by l.id collate "C"
  for update
);

-- name: UnarchiveTopic :execrows
update public.topics set archived_at = null
where id = sqlc.arg(id) and archived_at is not null;

-- name: DeleteTopic :execrows
delete from public.topics where id = sqlc.arg(id);

-- ============================================================
-- Items CRUD
-- ============================================================

-- name: UpsertItem :one
insert into public.items (
  id, course_id, topic_id, problem_id, kind, title, summary, difficulty,
  estimated_minutes, prereqs, curriculum_role, required_for_completion,
  skill_ids, learning_objectives, content_version, pass_pct,
  sort_order, svg, icon, lesson_body
)
values (
  sqlc.arg(id),
  sqlc.arg(course_id),
  sqlc.narg(topic_id),
  sqlc.narg(problem_id),
  coalesce(sqlc.narg(kind), 'problem'),
  sqlc.narg(title),
  sqlc.narg(summary),
  sqlc.narg(difficulty),
  sqlc.narg(estimated_minutes),
  coalesce(sqlc.narg(prereqs), '{}'::text[]),
  sqlc.narg(curriculum_role),
  sqlc.narg(required_for_completion),
  coalesce(sqlc.narg(skill_ids), '{}'::text[]),
  coalesce(sqlc.narg(learning_objectives), '{}'::text[]),
  coalesce(sqlc.narg(content_version), '1'),
  case when coalesce(sqlc.narg(kind), 'problem') = 'quiz' then 100 else sqlc.narg(pass_pct)::int end,
  coalesce(sqlc.narg(sort_order), 0),
  sqlc.narg(svg),
  sqlc.narg(icon),
  sqlc.narg(lesson_body)
)
on conflict (id) do update set
  course_id = excluded.course_id,
  topic_id = excluded.topic_id,
  problem_id = excluded.problem_id,
  kind = excluded.kind,
  title = excluded.title,
  summary = excluded.summary,
  difficulty = excluded.difficulty,
  estimated_minutes = excluded.estimated_minutes,
  prereqs = excluded.prereqs,
  curriculum_role = excluded.curriculum_role,
  required_for_completion = excluded.required_for_completion,
  skill_ids = excluded.skill_ids,
  learning_objectives = excluded.learning_objectives,
  content_version = excluded.content_version,
  pass_pct = case when excluded.kind = 'quiz' then 100 else excluded.pass_pct end,
  sort_order = excluded.sort_order,
  svg = excluded.svg,
  icon = excluded.icon,
  lesson_body = excluded.lesson_body,
  updated_at = now()
returning
  id, course_id, topic_id, kind, problem_id,
  coalesce(title, '') as title, coalesce(summary, '') as summary,
  difficulty, estimated_minutes, prereqs,
  coalesce(curriculum_role, case
    when kind = 'reading' then 'core'
    when kind = 'quiz' then 'assessment'
    when kind = 'problem' and coalesce(topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) as curriculum_role,
  coalesce(required_for_completion, coalesce(curriculum_role, case
    when kind = 'reading' then 'core'
    when kind = 'quiz' then 'assessment'
    when kind = 'problem' and coalesce(topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) in ('core', 'assessment')) as required_for_completion,
  coalesce(skill_ids, '{}'::text[]) as skill_ids,
  coalesce(learning_objectives, '{}'::text[]) as learning_objectives,
  content_version,
  pass_pct,
  (published_at is not null)::boolean as published,
  published_at,
  sort_order,
  coalesce(svg, '') as svg, coalesce(icon, '') as icon,
  lesson_body, (archived_at is not null)::boolean as archived;

-- name: UpdateItem :one
update public.items
set
  course_id = coalesce(sqlc.narg(course_id), course_id),
  topic_id = coalesce(sqlc.narg(topic_id), topic_id),
  problem_id = coalesce(sqlc.narg(problem_id), problem_id),
  kind = coalesce(sqlc.narg(kind), kind),
  title = coalesce(sqlc.narg(title), title),
  summary = coalesce(sqlc.narg(summary), summary),
  difficulty = coalesce(sqlc.narg(difficulty), difficulty),
  estimated_minutes = coalesce(sqlc.narg(estimated_minutes), estimated_minutes),
  prereqs = coalesce(sqlc.narg(prereqs), prereqs),
  curriculum_role = coalesce(sqlc.narg(curriculum_role), curriculum_role),
  required_for_completion = coalesce(sqlc.narg(required_for_completion), required_for_completion),
  skill_ids = coalesce(sqlc.narg(skill_ids), skill_ids),
  learning_objectives = coalesce(sqlc.narg(learning_objectives), learning_objectives),
  content_version = coalesce(sqlc.narg(content_version), content_version),
  pass_pct = case
    when coalesce(sqlc.narg(kind), kind) = 'quiz' then 100
    else coalesce(sqlc.narg(pass_pct)::int, pass_pct)
  end,
  sort_order = coalesce(sqlc.narg(sort_order), sort_order),
  svg = coalesce(sqlc.narg(svg), svg),
  icon = coalesce(sqlc.narg(icon), icon),
  lesson_body = coalesce(sqlc.narg(lesson_body), lesson_body),
  updated_at = now()
where id = sqlc.arg(id)
returning
  id, course_id, topic_id, kind, problem_id,
  coalesce(title, '') as title, coalesce(summary, '') as summary,
  difficulty, estimated_minutes, prereqs,
  coalesce(curriculum_role, case
    when kind = 'reading' then 'core'
    when kind = 'quiz' then 'assessment'
    when kind = 'problem' and coalesce(topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) as curriculum_role,
  coalesce(required_for_completion, coalesce(curriculum_role, case
    when kind = 'reading' then 'core'
    when kind = 'quiz' then 'assessment'
    when kind = 'problem' and coalesce(topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) in ('core', 'assessment')) as required_for_completion,
  coalesce(skill_ids, '{}'::text[]) as skill_ids,
  coalesce(learning_objectives, '{}'::text[]) as learning_objectives,
  content_version,
  pass_pct,
  (published_at is not null)::boolean as published,
  published_at,
  sort_order,
  coalesce(svg, '') as svg, coalesce(icon, '') as icon,
  lesson_body, (archived_at is not null)::boolean as archived;

-- name: ArchiveItem :execrows
update public.items set archived_at = now(), updated_at = now()
where id = sqlc.arg(id) and archived_at is null;

-- name: UnarchiveItem :execrows
update public.items set archived_at = null, updated_at = now()
where id = sqlc.arg(id) and archived_at is not null;

-- name: DeleteItem :execrows
delete from public.items where id = sqlc.arg(id);

-- name: ItemTopicAndProblem :one
select id, topic_id, problem_id, kind
from public.items
where id = sqlc.arg(id);

-- name: GetItemByID :one
select
  id, course_id, topic_id, kind, problem_id,
  coalesce(title, '') as title, coalesce(summary, '') as summary,
  difficulty, estimated_minutes, prereqs,
  coalesce(curriculum_role, case
    when kind = 'reading' then 'core'
    when kind = 'quiz' then 'assessment'
    when kind = 'problem' and coalesce(topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) as curriculum_role,
  coalesce(required_for_completion, coalesce(curriculum_role, case
    when kind = 'reading' then 'core'
    when kind = 'quiz' then 'assessment'
    when kind = 'problem' and coalesce(topic_id, '') like 'prep-%-all' then 'reference'
    else 'core'
  end) in ('core', 'assessment')) as required_for_completion,
  coalesce(skill_ids, '{}'::text[]) as skill_ids,
  coalesce(learning_objectives, '{}'::text[]) as learning_objectives,
  content_version,
  pass_pct,
  (published_at is not null)::boolean as published,
  published_at,
  sort_order,
  coalesce(svg, '') as svg, coalesce(icon, '') as icon,
  lesson_body, (archived_at is not null)::boolean as archived
from public.items
where id = sqlc.arg(id);

-- name: ListTopicItemSortOrders :many
select id, sort_order
from public.items
where topic_id = sqlc.arg(topic_id)
order by sort_order, id;

-- name: SetItemSortOrder :execrows
update public.items
set sort_order = sqlc.arg(sort_order), updated_at = now()
where id = sqlc.arg(id);

-- name: CountOtherActiveItemsForProblem :one
select count(*)::int as count
from public.items
where problem_id = sqlc.arg(problem_id)
  and archived_at is null
  and id <> sqlc.arg(exclude_id);

-- ============================================================
-- Problems CRUD
-- ============================================================

-- name: UpsertProblem :one
insert into public.problems (
  id, title, difficulty, summary, pattern, visual,
  time_complexity, space_complexity, source_url, region_id, narrative,
  svg, icon, plugin_id, extra
)
values (
  sqlc.arg(id),
  sqlc.arg(title),
  coalesce(sqlc.narg(difficulty), 'Medium'),
  sqlc.narg(summary),
  sqlc.narg(pattern),
  sqlc.narg(visual),
  sqlc.narg(time_complexity),
  sqlc.narg(space_complexity),
  sqlc.narg(source_url),
  sqlc.narg(region_id),
  sqlc.narg(narrative),
  sqlc.narg(svg),
  sqlc.narg(icon),
  coalesce(sqlc.narg(plugin_id), sqlc.arg(id)),
  coalesce(sqlc.narg(extra), '{}'::jsonb)
)
on conflict (id) do update set
  title = excluded.title,
  difficulty = excluded.difficulty,
  summary = excluded.summary,
  pattern = excluded.pattern,
  visual = excluded.visual,
  time_complexity = excluded.time_complexity,
  space_complexity = excluded.space_complexity,
  source_url = excluded.source_url,
  region_id = excluded.region_id,
  narrative = excluded.narrative,
  svg = excluded.svg,
  icon = excluded.icon,
  plugin_id = excluded.plugin_id,
  extra = excluded.extra,
  updated_at = now()
returning
  id, title, difficulty,
  coalesce(summary, '') as summary,
  coalesce(pattern, '') as pattern,
  coalesce(visual, '') as visual,
  coalesce(time_complexity, '') as time_complexity,
  coalesce(space_complexity, '') as space_complexity,
  coalesce(source_url, '') as source_url,
  coalesce(narrative, '') as narrative,
  coalesce(region_id, '') as region_id,
  coalesce(svg, '') as svg,
  coalesce(icon, '') as icon,
  coalesce(plugin_id, id) as plugin_id,
  extra,
  (archived_at is not null)::boolean as archived;

-- name: UpdateProblem :one
update public.problems
set
  title = coalesce(sqlc.narg(title), title),
  difficulty = coalesce(sqlc.narg(difficulty), difficulty),
  summary = coalesce(sqlc.narg(summary), summary),
  pattern = coalesce(sqlc.narg(pattern), pattern),
  visual = coalesce(sqlc.narg(visual), visual),
  time_complexity = coalesce(sqlc.narg(time_complexity), time_complexity),
  space_complexity = coalesce(sqlc.narg(space_complexity), space_complexity),
  source_url = coalesce(sqlc.narg(source_url), source_url),
  region_id = coalesce(sqlc.narg(region_id), region_id),
  narrative = coalesce(sqlc.narg(narrative), narrative),
  svg = coalesce(sqlc.narg(svg), svg),
  icon = coalesce(sqlc.narg(icon), icon),
  plugin_id = coalesce(sqlc.narg(plugin_id), plugin_id),
  extra = coalesce(sqlc.narg(extra), extra),
  updated_at = now()
where id = sqlc.arg(id)
returning
  id, title, difficulty,
  coalesce(summary, '') as summary,
  coalesce(pattern, '') as pattern,
  coalesce(visual, '') as visual,
  coalesce(time_complexity, '') as time_complexity,
  coalesce(space_complexity, '') as space_complexity,
  coalesce(source_url, '') as source_url,
  coalesce(narrative, '') as narrative,
  coalesce(region_id, '') as region_id,
  coalesce(svg, '') as svg,
  coalesce(icon, '') as icon,
  coalesce(plugin_id, id) as plugin_id,
  extra,
  (archived_at is not null)::boolean as archived;

-- name: ArchiveProblem :execrows
update public.problems set archived_at = now(), updated_at = now()
where id = sqlc.arg(id) and archived_at is null;

-- name: ArchiveQuestionsByProblem :execrows
update public.quiz_questions set archived_at = now()
where problem_id = sqlc.arg(problem_id) and archived_at is null;

-- name: UnarchiveProblem :execrows
update public.problems set archived_at = null, updated_at = now()
where id = sqlc.arg(id) and archived_at is not null;

-- name: DeleteProblem :execrows
delete from public.problems where id = sqlc.arg(id);

-- ============================================================
-- Tags / solutions helpers for problem editor
-- ============================================================

-- name: UpsertTag :exec
insert into public.tags (id, label, color)
values (sqlc.arg(id), sqlc.narg(label), sqlc.narg(color))
on conflict (id) do update set
  label = coalesce(excluded.label, public.tags.label),
  color = coalesce(excluded.color, public.tags.color);

-- name: SetProblemTags :exec
-- caller deletes then inserts; this is the insert
insert into public.problem_tags (problem_id, tag_id)
values (sqlc.arg(problem_id), sqlc.arg(tag_id))
on conflict do nothing;

-- name: ClearProblemTags :exec
delete from public.problem_tags where problem_id = sqlc.arg(problem_id);

-- name: UpsertSolution :one
insert into public.solutions (
  problem_id, language, file, code, is_primary, sort_order,
  method_summary, method_time_complexity, method_space_complexity,
  approach_id, approach_label
)
values (
  sqlc.arg(problem_id),
  coalesce(sqlc.narg(language), 'go'),
  coalesce(sqlc.narg(file), 'solution'),
  sqlc.arg(code),
  coalesce(sqlc.narg(is_primary), false),
  coalesce(sqlc.narg(sort_order), 0),
  nullif(sqlc.arg(method_summary)::text, ''),
  nullif(sqlc.arg(method_time_complexity)::text, ''),
  nullif(sqlc.arg(method_space_complexity)::text, ''),
  nullif(sqlc.arg(approach_id)::text, ''),
  nullif(sqlc.arg(approach_label)::text, '')
)
on conflict (problem_id, language, file) do update set
  code = excluded.code,
  is_primary = excluded.is_primary,
  sort_order = excluded.sort_order,
  method_summary = excluded.method_summary,
  method_time_complexity = excluded.method_time_complexity,
  method_space_complexity = excluded.method_space_complexity,
  approach_id = excluded.approach_id,
  approach_label = excluded.approach_label
returning id::text as id, language, file, code, is_primary, sort_order,
  coalesce(method_summary, '') as method_summary,
  coalesce(method_time_complexity, '') as method_time_complexity,
  coalesce(method_space_complexity, '') as method_space_complexity,
  coalesce(approach_id, '') as approach_id,
  coalesce(approach_label, '') as approach_label;

-- name: DeleteSolution :execrows
delete from public.solutions where id = sqlc.arg(id)::uuid;

-- name: ClearProblemSolutions :exec
delete from public.solutions where problem_id = sqlc.arg(problem_id);

-- ============================================================
-- Problem animation variants CRUD
-- ============================================================

-- name: UpsertProblemAnimation :exec
insert into public.problem_animations (problem_id, animation_id, label, is_default, sort_order)
values (
  sqlc.arg(problem_id),
  sqlc.arg(animation_id),
  sqlc.narg(label),
  coalesce(sqlc.narg(is_default), false),
  coalesce(sqlc.narg(sort_order), 0)
)
on conflict (problem_id, animation_id) do update set
  label = excluded.label,
  is_default = excluded.is_default,
  sort_order = excluded.sort_order;

-- name: ClearProblemAnimations :exec
delete from public.problem_animations where problem_id = sqlc.arg(problem_id);

-- ============================================================
-- Quiz questions + choices CRUD
-- ============================================================

-- name: UpsertQuizQuestion :one
insert into public.quiz_questions (id, problem_id, prompt, explain, sort_order, difficulty)
values (
  sqlc.arg(id),
  sqlc.narg(problem_id),
  sqlc.arg(prompt),
  sqlc.narg(explain),
  coalesce(sqlc.narg(sort_order), 0),
  sqlc.narg(difficulty)
)
on conflict (id) do update set
  problem_id = excluded.problem_id,
  prompt = excluded.prompt,
  explain = excluded.explain,
  sort_order = excluded.sort_order,
  difficulty = excluded.difficulty
returning
  id, problem_id, prompt, coalesce(explain, '') as explain, sort_order,
  (archived_at is not null)::boolean as archived,
  coalesce(difficulty, '') as difficulty;

-- name: UpdateQuizQuestion :one
update public.quiz_questions
set
  prompt = coalesce(sqlc.narg(prompt), prompt),
  explain = coalesce(sqlc.narg(explain), explain),
  sort_order = coalesce(sqlc.narg(sort_order), sort_order),
  problem_id = coalesce(sqlc.narg(problem_id), problem_id),
  difficulty = coalesce(sqlc.narg(difficulty), difficulty)
where id = sqlc.arg(id)
returning
  id, problem_id, prompt, coalesce(explain, '') as explain, sort_order,
  (archived_at is not null)::boolean as archived,
  coalesce(difficulty, '') as difficulty;

-- name: ArchiveQuizQuestion :execrows
update public.quiz_questions set archived_at = now()
where id = sqlc.arg(id) and archived_at is null;

-- name: UnarchiveQuizQuestion :execrows
update public.quiz_questions set archived_at = null
where id = sqlc.arg(id) and archived_at is not null;

-- name: DeleteQuizQuestion :execrows
delete from public.quiz_questions where id = sqlc.arg(id);

-- name: UpsertQuizChoice :one
insert into public.quiz_choices (id, question_id, label, is_correct, sort_order)
values (
  sqlc.arg(id),
  sqlc.arg(question_id),
  sqlc.arg(label),
  coalesce(sqlc.narg(is_correct), false),
  coalesce(sqlc.narg(sort_order), 0)
)
on conflict (id) do update set
  question_id = excluded.question_id,
  label = excluded.label,
  is_correct = excluded.is_correct,
  sort_order = excluded.sort_order
where quiz_choices.question_id = excluded.question_id
returning id, question_id, label, is_correct, sort_order;

-- name: DeleteQuizChoice :execrows
delete from public.quiz_choices where id = sqlc.arg(id);

-- name: ClearQuizChoices :exec
delete from public.quiz_choices where question_id = sqlc.arg(question_id);

-- name: ListQuizChoices :many
select id, question_id, label, is_correct, sort_order
from public.quiz_choices
where question_id = sqlc.arg(question_id)
order by sort_order, id;
