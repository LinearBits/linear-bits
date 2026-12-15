-- Learner-state queries. Server-side merge lives in the ON CONFLICT clauses so a
-- concurrent push from a second device converges to the same value the client's
-- pure merge produces. Owner-scoped by profile_id on every statement.

-- ---------------------------------------------------------------- problem_progress

-- name: ListProblemProgress :many
select problem_id, attempts, correct, streak, best_streak, mastered,
       run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels
from public.problem_progress
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc, problem_id desc
limit sqlc.arg(lim);

-- name: ListProblemProgressPage :many
select problem_id, attempts, correct, streak, best_streak, mastered,
       run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels
from public.problem_progress
where profile_id = sqlc.arg(profile_id)::uuid
  and (
    not sqlc.arg(has_cursor)::boolean
    or (updated_at, problem_id) < (
      sqlc.arg(cursor_at)::timestamptz,
      sqlc.arg(cursor_id)::text
    )
  )
order by updated_at desc, problem_id desc
limit sqlc.arg(lim);

-- name: UpsertProblemProgress :one
-- Field-wise monotonic merge: counters take the max, mastered latches, streak +
-- last_attempt_at come from whichever side attempted most recently. correct is
-- held to attempts, except on Dojo aggregate rows, where it is total stars.
-- The client mirrors its whole map on every push, so a row the merge would not
-- change is not rewritten (the where guard) and keeps its updated_at; the stored
-- row comes back from the fallback select instead.
with upserted as (
insert into public.problem_progress
  (profile_id, problem_id, attempts, correct, streak, best_streak, mastered,
   run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels)
values
  (sqlc.arg(profile_id)::uuid, sqlc.arg(problem_id), sqlc.arg(attempts), sqlc.arg(correct),
   sqlc.arg(streak), sqlc.arg(best_streak), sqlc.arg(mastered),
   sqlc.arg(run_passed),
   case when sqlc.arg(run_passed)::boolean
        then nullif(btrim(sqlc.arg(run_passed_version)::text), '') else null end,
   case when sqlc.arg(run_passed)::boolean
        then coalesce(sqlc.arg(run_passed_at)::timestamptz,
                      sqlc.arg(last_attempt_at)::timestamptz, now())
        else null end,
   sqlc.arg(last_attempt_at), now(), coalesce(sqlc.narg(dojo_levels)::jsonb, '{}'::jsonb))
on conflict (profile_id, problem_id) do update set
  attempts        = greatest(public.problem_progress.attempts, excluded.attempts),
  correct         = case
                      when excluded.problem_id like 'dojo:_%'
                      then greatest(public.problem_progress.correct, excluded.correct)
                      else least(
                        greatest(public.problem_progress.correct, excluded.correct),
                        greatest(public.problem_progress.attempts, excluded.attempts))
                    end,
  best_streak     = greatest(public.problem_progress.best_streak, excluded.best_streak),
  mastered        = public.problem_progress.mastered or excluded.mastered,
  run_passed_version = case
                         when excluded.run_passed
                          and (
                            public.problem_progress.run_passed = false
                            or public.problem_progress.run_passed_at is null
                            or excluded.run_passed_at >= public.problem_progress.run_passed_at
                          )
                         then excluded.run_passed_version
                         else public.problem_progress.run_passed_version end,
  run_passed_at   = greatest(
                      public.problem_progress.run_passed_at,
                      excluded.run_passed_at),
  run_passed      = public.problem_progress.run_passed or excluded.run_passed,
  streak          = case
                      when excluded.last_attempt_at is not null
                       and (public.problem_progress.last_attempt_at is null
                            or excluded.last_attempt_at >= public.problem_progress.last_attempt_at)
                      then excluded.streak
                      else public.problem_progress.streak end,
  last_attempt_at = greatest(public.problem_progress.last_attempt_at, excluded.last_attempt_at),
  dojo_levels     = public.merge_dojo_level_progress(public.problem_progress.dojo_levels, excluded.dojo_levels),
  updated_at      = now()
-- Same expressions as the set list above, against the stored values.
where (
  greatest(public.problem_progress.attempts, excluded.attempts),
  case
    when excluded.problem_id like 'dojo:_%'
    then greatest(public.problem_progress.correct, excluded.correct)
    else least(
      greatest(public.problem_progress.correct, excluded.correct),
      greatest(public.problem_progress.attempts, excluded.attempts))
  end,
  greatest(public.problem_progress.best_streak, excluded.best_streak),
  public.problem_progress.mastered or excluded.mastered,
  case
    when excluded.run_passed
     and (
       public.problem_progress.run_passed = false
       or public.problem_progress.run_passed_at is null
       or excluded.run_passed_at >= public.problem_progress.run_passed_at
     )
    then excluded.run_passed_version
    else public.problem_progress.run_passed_version end,
  greatest(public.problem_progress.run_passed_at, excluded.run_passed_at),
  public.problem_progress.run_passed or excluded.run_passed,
  case
    when excluded.last_attempt_at is not null
     and (public.problem_progress.last_attempt_at is null
          or excluded.last_attempt_at >= public.problem_progress.last_attempt_at)
    then excluded.streak
    else public.problem_progress.streak end,
  greatest(public.problem_progress.last_attempt_at, excluded.last_attempt_at),
  public.merge_dojo_level_progress(public.problem_progress.dojo_levels, excluded.dojo_levels)
) is distinct from (
  public.problem_progress.attempts, public.problem_progress.correct,
  public.problem_progress.best_streak, public.problem_progress.mastered,
  public.problem_progress.run_passed_version, public.problem_progress.run_passed_at,
  public.problem_progress.run_passed, public.problem_progress.streak,
  public.problem_progress.last_attempt_at, public.problem_progress.dojo_levels
)
returning problem_id, attempts, correct, streak, best_streak, mastered,
          run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels
)
select problem_id, attempts, correct, streak, best_streak, mastered,
       run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels
from upserted
union all
select problem_id, attempts, correct, streak, best_streak, mastered,
       run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels
from public.problem_progress
where profile_id = sqlc.arg(profile_id)::uuid and problem_id = sqlc.arg(problem_id)
  and not exists (select 1 from upserted);

-- ---------------------------------------------------------------- review_schedule

-- name: ListReviewSchedule :many
select problem_id, due, interval_days, reps, fsrs, updated_at
from public.review_schedule
where profile_id = sqlc.arg(profile_id)::uuid
order by due asc, problem_id desc
limit sqlc.arg(lim);

-- name: ListReviewSchedulePage :many
select problem_id, due, interval_days, reps, fsrs, updated_at
from public.review_schedule
where profile_id = sqlc.arg(profile_id)::uuid
  and (
    not sqlc.arg(has_cursor)::boolean
    or (updated_at, problem_id) < (
      sqlc.arg(cursor_at)::timestamptz,
      sqlc.arg(cursor_id)::text
    )
  )
order by updated_at desc, problem_id desc
limit sqlc.arg(lim);

-- name: ListDueReviews :many
select problem_id, due, interval_days, reps, fsrs, updated_at
from public.review_schedule
where profile_id = sqlc.arg(profile_id)::uuid and due <= sqlc.arg(at)
order by due asc
limit sqlc.arg(lim);

-- name: UpsertReviewCard :one
-- Higher reps wins; tie -> later due. Mirrors client mergeSrsCard (reps then due).
-- FSRS: never replace a non-empty scheduler blob with null/{} from the winner.
-- A card the merge would not change is not rewritten; see UpsertProblemProgress.
with upserted as (
insert into public.review_schedule
  (profile_id, problem_id, due, interval_days, reps, fsrs, updated_at)
values
  (sqlc.arg(profile_id)::uuid, sqlc.arg(problem_id), sqlc.arg(due),
   sqlc.arg(interval_days), sqlc.arg(reps), sqlc.arg(fsrs), now())
-- Whole-card merge for due/interval (higher reps, or on a tie the later due).
-- FSRS is taken from the same winner, but an empty incoming blob preserves existing.
on conflict (profile_id, problem_id) do update set
  reps          = greatest(public.review_schedule.reps, excluded.reps),
  due           = case when excluded.reps > public.review_schedule.reps
                         or (excluded.reps = public.review_schedule.reps
                             and excluded.due > public.review_schedule.due)
                       then excluded.due else public.review_schedule.due end,
  interval_days = case when excluded.reps > public.review_schedule.reps
                         or (excluded.reps = public.review_schedule.reps
                             and excluded.due > public.review_schedule.due)
                       then excluded.interval_days else public.review_schedule.interval_days end,
  fsrs          = case
                    when excluded.reps > public.review_schedule.reps
                      or (excluded.reps = public.review_schedule.reps
                          and excluded.due > public.review_schedule.due)
                    then case
                      when excluded.fsrs is null
                        or excluded.fsrs = 'null'::jsonb
                        or excluded.fsrs = '{}'::jsonb
                      then public.review_schedule.fsrs
                      else excluded.fsrs
                    end
                    when excluded.reps < public.review_schedule.reps
                      or (excluded.reps = public.review_schedule.reps
                          and excluded.due < public.review_schedule.due)
                    then case
                      when public.review_schedule.fsrs is null
                        or public.review_schedule.fsrs = 'null'::jsonb
                        or public.review_schedule.fsrs = '{}'::jsonb
                      then excluded.fsrs
                      else public.review_schedule.fsrs
                    end
                    else case
                      when excluded.fsrs is null
                        or excluded.fsrs = 'null'::jsonb
                        or excluded.fsrs = '{}'::jsonb
                      then public.review_schedule.fsrs
                      else excluded.fsrs
                    end
                  end,
  updated_at    = now()
-- Only the winner moves reps/due/interval, and a winner always changes reps or
-- due; a losing or tied card can still only fill or replace the FSRS blob.
where excluded.reps > public.review_schedule.reps
   or (excluded.reps = public.review_schedule.reps
       and excluded.due > public.review_schedule.due)
   or case
        when excluded.reps < public.review_schedule.reps
          or (excluded.reps = public.review_schedule.reps
              and excluded.due < public.review_schedule.due)
        then case
          when public.review_schedule.fsrs is null
            or public.review_schedule.fsrs = 'null'::jsonb
            or public.review_schedule.fsrs = '{}'::jsonb
          then excluded.fsrs
          else public.review_schedule.fsrs
        end
        else case
          when excluded.fsrs is null
            or excluded.fsrs = 'null'::jsonb
            or excluded.fsrs = '{}'::jsonb
          then public.review_schedule.fsrs
          else excluded.fsrs
        end
      end is distinct from public.review_schedule.fsrs
returning problem_id, due, interval_days, reps, fsrs, updated_at
)
select problem_id, due, interval_days, reps, fsrs, updated_at from upserted
union all
select problem_id, due, interval_days, reps, fsrs, updated_at
from public.review_schedule
where profile_id = sqlc.arg(profile_id)::uuid and problem_id = sqlc.arg(problem_id)
  and not exists (select 1 from upserted);

-- ---------------------------------------------------------------- problem_attempts

-- name: InsertProblemAttempt :execrows
insert into public.problem_attempts (id, profile_id, problem_id, kind, correct, duration_ms, detail)
values (sqlc.arg(id)::uuid, sqlc.arg(profile_id)::uuid, sqlc.arg(problem_id),
        sqlc.arg(kind), sqlc.arg(correct), sqlc.arg(duration_ms), sqlc.arg(detail))
on conflict (id) do update set id = excluded.id
where public.problem_attempts.profile_id = excluded.profile_id
  and public.problem_attempts.problem_id = excluded.problem_id
  and public.problem_attempts.kind = excluded.kind
  and public.problem_attempts.correct = excluded.correct
  and public.problem_attempts.duration_ms is not distinct from excluded.duration_ms;

-- name: ListRecentMistakes :many
select id::text as id, problem_id, kind, correct, duration_ms,
  jsonb_strip_nulls(jsonb_build_object(
    'prompt', nullif(coalesce(detail->>'prompt', detail#>>'{learningEvent,prompt}'), ''),
    'picked', nullif(coalesce(detail->>'picked', detail#>>'{learningEvent,picked}'), ''),
    'answer', nullif(coalesce(detail->>'answer', detail#>>'{learningEvent,answer}'), '')
  )) as detail,
  created_at
from public.problem_attempts
where profile_id = sqlc.arg(profile_id)::uuid and correct = false
  -- A recommendation impression or click is logged as a non-correct event, not a mistake.
  and coalesce(detail#>>'{learningEvent,recommendationAction}', '') = ''
order by created_at desc, id desc
limit sqlc.arg(lim);

-- name: ListRecentMistakesPage :many
select id::text as id, problem_id, kind, correct, duration_ms,
  jsonb_strip_nulls(jsonb_build_object(
    'prompt', nullif(coalesce(detail->>'prompt', detail#>>'{learningEvent,prompt}'), ''),
    'picked', nullif(coalesce(detail->>'picked', detail#>>'{learningEvent,picked}'), ''),
    'answer', nullif(coalesce(detail->>'answer', detail#>>'{learningEvent,answer}'), '')
  )) as detail,
  created_at
from public.problem_attempts
where profile_id = sqlc.arg(profile_id)::uuid and correct = false
  -- A recommendation impression or click is logged as a non-correct event, not a mistake.
  and coalesce(detail#>>'{learningEvent,recommendationAction}', '') = ''
  and (
    not sqlc.arg(has_cursor)::boolean
    or (created_at, id) < (
      sqlc.arg(cursor_at)::timestamptz,
      sqlc.arg(cursor_id)::uuid
    )
  )
order by created_at desc, id desc
limit sqlc.arg(lim);

-- ---------------------------------------------------------------- learning_notes

-- name: ListNotes :many
select item_id, kind, body, updated_at, archived_at
from public.learning_notes
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc
limit sqlc.arg(lim);

-- name: ListNotesPage :many
select item_id, kind, body, updated_at, archived_at
from public.learning_notes
where profile_id = sqlc.arg(profile_id)::uuid
  and (
    not sqlc.arg(has_cursor)::boolean
    or (updated_at, item_id, kind) < (
      sqlc.arg(cursor_updated_at)::timestamptz,
      sqlc.arg(cursor_item_id)::text,
      sqlc.arg(cursor_variant)::text
    )
  )
order by updated_at desc, item_id desc, kind desc
limit sqlc.arg(lim);

-- name: UpsertNote :one
insert into public.learning_notes (profile_id, item_id, kind, body, updated_at)
values (sqlc.arg(profile_id)::uuid, sqlc.arg(item_id), sqlc.arg(kind), sqlc.arg(body), sqlc.arg(updated_at))
on conflict (profile_id, item_id, kind) do update set
  body       = case
                 when excluded.updated_at >= public.learning_notes.updated_at
                 then excluded.body
                 else public.learning_notes.body
               end,
  updated_at = greatest(public.learning_notes.updated_at, excluded.updated_at)
returning item_id, kind, body, updated_at;

-- name: SetNoteArchived :one
update public.learning_notes
set archived_at = case when sqlc.arg(archived)::boolean then coalesce(archived_at, now()) else null end
where profile_id = sqlc.arg(profile_id)::uuid and item_id = sqlc.arg(item_id) and kind = sqlc.arg(kind)
returning archived_at;

-- name: DeleteNote :execrows
-- Records the delete so a device still holding the note cannot push it back
-- (see learning_sync_tombstones). Like an upsert, a delete is last-write-wins:
-- a note edited after deleted_at (on another device) is newer and stays.
with tombstone as (
  insert into public.learning_sync_tombstones (profile_id, collection, item_id, variant, deleted_at)
  values (sqlc.arg(profile_id)::uuid, 'note', sqlc.arg(item_id)::text, sqlc.arg(kind)::text,
          sqlc.arg(deleted_at)::timestamptz)
  on conflict (profile_id, collection, item_id, variant) do update set
    deleted_at = greatest(public.learning_sync_tombstones.deleted_at, excluded.deleted_at)
)
delete from public.learning_notes
where profile_id = sqlc.arg(profile_id)::uuid and item_id = sqlc.arg(item_id)::text and kind = sqlc.arg(kind)::text
  and updated_at <= sqlc.arg(deleted_at)::timestamptz;

-- ---------------------------------------------------------------- code_drafts

-- name: ListCodeDrafts :many
select item_id, language, code, updated_at
from public.code_drafts
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc
limit sqlc.arg(lim);

-- name: ListCodeDraftsPage :many
select item_id, language, code, updated_at
from public.code_drafts
where profile_id = sqlc.arg(profile_id)::uuid
  and (
    not sqlc.arg(has_cursor)::boolean
    or (updated_at, item_id, language) < (
      sqlc.arg(cursor_updated_at)::timestamptz,
      sqlc.arg(cursor_item_id)::text,
      sqlc.arg(cursor_variant)::text
    )
  )
order by updated_at desc, item_id desc, language desc
limit sqlc.arg(lim);

-- name: UpsertCodeDraft :one
-- Last-write-wins by the client's updated_at: an older push never replaces a
-- newer draft's code.
insert into public.code_drafts (profile_id, item_id, language, code, updated_at)
values (sqlc.arg(profile_id)::uuid, sqlc.arg(item_id), sqlc.arg(language), sqlc.arg(code), sqlc.arg(updated_at))
on conflict (profile_id, item_id, language) do update set
  code = case
    when excluded.updated_at >= public.code_drafts.updated_at
    then excluded.code
    else public.code_drafts.code
  end,
  updated_at = greatest(public.code_drafts.updated_at, excluded.updated_at)
returning item_id, language, code, updated_at;

-- name: DeleteCodeDraft :execrows
with tombstone as (
  insert into public.learning_sync_tombstones (profile_id, collection, item_id, variant, deleted_at)
  values (sqlc.arg(profile_id)::uuid, 'draft', sqlc.arg(item_id)::text, sqlc.arg(language)::text,
          sqlc.arg(deleted_at)::timestamptz)
  on conflict (profile_id, collection, item_id, variant) do update set
    deleted_at = greatest(public.learning_sync_tombstones.deleted_at, excluded.deleted_at)
)
delete from public.code_drafts
where profile_id = sqlc.arg(profile_id)::uuid
  and item_id = sqlc.arg(item_id)::text
  and language = sqlc.arg(language)::text
  and updated_at <= sqlc.arg(deleted_at)::timestamptz;

-- ---------------------------------------------------------------- problem_memory_cards

-- Personal prose and scene JSON merge independently by client edit time. Every
-- statement remains owner-scoped; opaque problem ids intentionally have no
-- content-table foreign key.

-- name: ListProblemMemoryCards :many
select *
from public.problem_memory_cards
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc
limit sqlc.arg(lim);

-- name: UpsertProblemMemoryPersonal :one
insert into public.problem_memory_cards
  (profile_id, problem_id, personal_title, personal_body, personal_updated_at)
values
  (sqlc.arg(profile_id)::uuid, sqlc.arg(problem_id), sqlc.arg(personal_title),
   sqlc.arg(personal_body), sqlc.arg(personal_updated_at)::timestamptz)
on conflict (profile_id, problem_id) do update set
  personal_title = case
    when excluded.personal_updated_at >= coalesce(
      public.problem_memory_cards.personal_updated_at,
      '-infinity'::timestamptz
    )
    then excluded.personal_title
    else public.problem_memory_cards.personal_title
  end,
  personal_body = case
    when excluded.personal_updated_at >= coalesce(
      public.problem_memory_cards.personal_updated_at,
      '-infinity'::timestamptz
    )
    then excluded.personal_body
    else public.problem_memory_cards.personal_body
  end,
  personal_updated_at = greatest(
    public.problem_memory_cards.personal_updated_at,
    excluded.personal_updated_at
  ),
  updated_at = case
    when excluded.personal_updated_at >= coalesce(
      public.problem_memory_cards.personal_updated_at,
      '-infinity'::timestamptz
    )
    then now()
    else public.problem_memory_cards.updated_at
  end
returning *;

-- name: UpsertProblemMemoryScene :one
insert into public.problem_memory_cards
  (profile_id, problem_id, scene, scene_updated_at)
values
  (sqlc.arg(profile_id)::uuid, sqlc.arg(problem_id), sqlc.arg(scene)::jsonb,
   sqlc.arg(scene_updated_at)::timestamptz)
on conflict (profile_id, problem_id) do update set
  scene = case
    when excluded.scene_updated_at >= coalesce(
      public.problem_memory_cards.scene_updated_at,
      '-infinity'::timestamptz
    )
    then excluded.scene
    else public.problem_memory_cards.scene
  end,
  scene_updated_at = greatest(
    public.problem_memory_cards.scene_updated_at,
    excluded.scene_updated_at
  ),
  updated_at = case
    when excluded.scene_updated_at >= coalesce(
      public.problem_memory_cards.scene_updated_at,
      '-infinity'::timestamptz
    )
    then now()
    else public.problem_memory_cards.updated_at
  end
returning *;

-- name: ClearProblemMemorySection :execrows
-- Clears one section of a card that keeps the other. A section edited after
-- deleted_at (on another device) is newer than the clear and stays.
update public.problem_memory_cards set
  personal_title      = case when sqlc.arg(personal)::boolean then null else personal_title end,
  personal_body       = case when sqlc.arg(personal)::boolean then null else personal_body end,
  personal_updated_at = case when sqlc.arg(personal)::boolean then null else personal_updated_at end,
  scene               = case when sqlc.arg(personal)::boolean then scene else null end,
  scene_updated_at    = case when sqlc.arg(personal)::boolean then scene_updated_at else null end,
  updated_at          = now()
where profile_id = sqlc.arg(profile_id)::uuid
  and problem_id = sqlc.arg(problem_id)::text
  and case
        when sqlc.arg(personal)::boolean
        then personal_updated_at <= sqlc.arg(deleted_at)::timestamptz and scene_updated_at is not null
        else scene_updated_at <= sqlc.arg(deleted_at)::timestamptz and personal_updated_at is not null
      end;

-- name: DeleteProblemMemoryCardSection :execrows
-- Deletes a card whose only section is the one being cleared (a card must
-- keep at least one section).
delete from public.problem_memory_cards
where profile_id = sqlc.arg(profile_id)::uuid
  and problem_id = sqlc.arg(problem_id)::text
  and case
        when sqlc.arg(personal)::boolean
        then personal_updated_at <= sqlc.arg(deleted_at)::timestamptz and scene_updated_at is null
        else scene_updated_at <= sqlc.arg(deleted_at)::timestamptz and personal_updated_at is null
      end;

-- ---------------------------------------------------------------- bookmarks

-- name: ListBookmarks :many
select item_id
from public.bookmarks
where profile_id = sqlc.arg(profile_id)::uuid
order by created_at desc
limit sqlc.arg(lim);

-- name: InsertBookmarks :exec
insert into public.bookmarks (profile_id, item_id)
select sqlc.arg(profile_id)::uuid, unnest(sqlc.arg(item_ids)::text[])
on conflict (profile_id, item_id) do nothing;

-- name: DeleteBookmarksForOwner :exec
delete from public.bookmarks where profile_id = sqlc.arg(profile_id)::uuid;

-- name: InsertBookmark :exec
insert into public.bookmarks (profile_id, item_id)
values (sqlc.arg(profile_id)::uuid, sqlc.arg(item_id))
on conflict (profile_id, item_id) do nothing;

-- -------------------------------------------------------------- problem_tags

-- name: ListProblemTags :many
select item_id, tags
from public.learner_problem_tags
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc, item_id
limit sqlc.arg(lim);

-- name: DeleteProblemTagsForOwner :exec
delete from public.learner_problem_tags where profile_id = sqlc.arg(profile_id)::uuid;

-- name: UpsertProblemTag :exec
insert into public.learner_problem_tags (profile_id, item_id, tags, updated_at)
values (
  sqlc.arg(profile_id)::uuid,
  sqlc.arg(item_id),
  sqlc.arg(tags)::text[],
  now()
)
on conflict (profile_id, item_id) do update set
  tags = excluded.tags,
  updated_at = excluded.updated_at;

-- ---------------------------------------------------------------- course_enrollments

-- name: ListEnrollments :many
select course_id, enrolled_at, last_item_id, progress, completed_at, updated_at
from public.course_enrollments
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc
limit sqlc.arg(lim);

-- name: UpsertEnrollment :one
-- Compare pointer freshness after acquiring the conflict row lock. Allow two
-- minutes of client clock skew. The batch reader fetches unchanged rows in a
-- fresh statement because a concurrent commit can be invisible to this snapshot.
insert into public.course_enrollments
  (profile_id, course_id, last_item_id, progress, completed_at, updated_at)
values
  (sqlc.arg(profile_id)::uuid, sqlc.arg(course_id), sqlc.arg(last_item_id),
   sqlc.arg(progress), sqlc.arg(completed_at), clock_timestamp())
on conflict (profile_id, course_id) do update set
  last_item_id = case
    when excluded.last_item_id is not null
      and coalesce(sqlc.narg(pointer_updated_at)::timestamptz, statement_timestamp()) + interval '2 minutes'
        > public.course_enrollments.updated_at
    then excluded.last_item_id
    else public.course_enrollments.last_item_id
  end,
  progress     = greatest(public.course_enrollments.progress, excluded.progress),
  completed_at = coalesce(public.course_enrollments.completed_at, excluded.completed_at),
  updated_at   = greatest(public.course_enrollments.updated_at, clock_timestamp())
where (
  excluded.last_item_id is not null
  and excluded.last_item_id is distinct from public.course_enrollments.last_item_id
  and coalesce(sqlc.narg(pointer_updated_at)::timestamptz, statement_timestamp()) + interval '2 minutes'
    > public.course_enrollments.updated_at
) or excluded.progress > public.course_enrollments.progress
  or (public.course_enrollments.completed_at is null and excluded.completed_at is not null)
returning course_id, enrolled_at, last_item_id, progress, completed_at, updated_at;

-- name: GetEnrollment :one
select course_id, enrolled_at, last_item_id, progress, completed_at, updated_at
from public.course_enrollments
where profile_id = sqlc.arg(profile_id)::uuid and course_id = sqlc.arg(course_id);

-- ---------------------------------------------------------------- lesson_reads

-- name: ListLessonReads :many
select item_id, read_at
from public.lesson_reads
where profile_id = sqlc.arg(profile_id)::uuid
order by read_at desc
limit sqlc.arg(lim);

-- name: UpsertLessonRead :one
-- Earliest read_at wins so a late device cannot erase the first-read moment.
-- A new read is stamped with the item's content version at the time it was
-- recorded; a stored row keeps its stamp (a re-push of an old read is not a
-- read of the current version), so course credentials sign the version read.
insert into public.lesson_reads (profile_id, item_id, read_at, content_version)
values (sqlc.arg(profile_id)::uuid, sqlc.arg(item_id), sqlc.arg(read_at),
        (select left(coalesce(nullif(btrim(i.content_version), ''), '1'), 80)
         from public.items i where i.id = sqlc.arg(item_id)))
on conflict (profile_id, item_id) do update set
  read_at = least(public.lesson_reads.read_at, excluded.read_at)
-- inserted is true only for a row this statement created (xmax = 0 on an
-- insert, the updating transaction's id on a conflict update), so PUT
-- /api/reads can announce LessonCompleted for new reads only. course_id names
-- the reading's course for subscribers that sync per course (ERP training).
returning item_id, read_at, (xmax = 0)::boolean as inserted,
  coalesce((select i.course_id from public.items i where i.id = lesson_reads.item_id), '')::text as course_id;

-- name: DeleteLessonRead :execrows
with tombstone as (
  insert into public.learning_sync_tombstones (profile_id, collection, item_id, variant, deleted_at)
  values (sqlc.arg(profile_id)::uuid, 'read', sqlc.arg(item_id)::text, '',
          sqlc.arg(deleted_at)::timestamptz)
  on conflict (profile_id, collection, item_id, variant) do update set
    deleted_at = greatest(public.learning_sync_tombstones.deleted_at, excluded.deleted_at)
)
delete from public.lesson_reads
where profile_id = sqlc.arg(profile_id)::uuid and item_id = sqlc.arg(item_id)::text;

-- ---------------------------------------------------------------- learning_sync_tombstones

-- name: UpsertSyncTombstone :exec
insert into public.learning_sync_tombstones (profile_id, collection, item_id, variant, deleted_at)
values (sqlc.arg(profile_id)::uuid, sqlc.arg(collection)::text, sqlc.arg(item_id)::text,
        sqlc.arg(variant)::text, sqlc.arg(deleted_at)::timestamptz)
on conflict (profile_id, collection, item_id, variant) do update set
  deleted_at = greatest(public.learning_sync_tombstones.deleted_at, excluded.deleted_at);

-- name: ListSyncTombstones :many
-- Newest deletes first. With filter_items, only the given item ids: a sync
-- write checks just the rows it is about to upsert.
select item_id, variant, deleted_at
from public.learning_sync_tombstones
where profile_id = sqlc.arg(profile_id)::uuid
  and collection = sqlc.arg(collection)::text
  and (not sqlc.arg(filter_items)::boolean or item_id = any(sqlc.arg(item_ids)::text[]))
order by deleted_at desc, item_id, variant
limit sqlc.arg(lim);

-- name: ListSyncTombstonesForRows :many
-- Delete records for exactly the (item_id, variant) rows a sync write is about
-- to upsert, so no cap can push a matching record out of the answer.
-- The two unnests in one select list zip pairwise (equal-length arrays).
select item_id, variant, deleted_at
from public.learning_sync_tombstones
where profile_id = sqlc.arg(profile_id)::uuid
  and collection = sqlc.arg(collection)::text
  and (item_id, variant) in (
    select unnest(sqlc.arg(item_ids)::text[]), unnest(sqlc.arg(variants)::text[])
  );

-- ---------------------------------------------------------------- assessment_results

-- name: ListAssessmentResults :many
select checkpoint_id, best_pct, attempts, passed_at, updated_at, correct_question_ids
from public.assessment_results
where profile_id = sqlc.arg(profile_id)::uuid
  and checkpoint_id not like 'recall-dojo:%'
order by updated_at desc
limit sqlc.arg(lim);

-- name: UpsertAssessmentResult :one
-- correct_question_ids is authoritative server state, so a null argument means
-- "caller does not know" and preserves the stored set; only the grader passes a
-- value, and its value replaces (never unions) so a wrong re-answer can retract.
-- A result the merge would not change is not rewritten; see
-- UpsertProblemProgress.
with upserted as (
insert into public.assessment_results
  (profile_id, checkpoint_id, best_pct, attempts, passed_at, correct_question_ids, updated_at)
values
  (sqlc.arg(profile_id)::uuid, sqlc.arg(checkpoint_id), sqlc.arg(best_pct),
   sqlc.arg(attempts), sqlc.arg(passed_at),
   coalesce(sqlc.narg(correct_question_ids)::text[], '{}'::text[]), now())
on conflict (profile_id, checkpoint_id) do update set
  best_pct   = greatest(public.assessment_results.best_pct, excluded.best_pct),
  attempts   = greatest(public.assessment_results.attempts, excluded.attempts),
  passed_at  = case
                 when public.assessment_results.passed_at is null then excluded.passed_at
                 when excluded.passed_at is null then public.assessment_results.passed_at
                 else least(public.assessment_results.passed_at, excluded.passed_at)
               end,
  correct_question_ids = coalesce(
    sqlc.narg(correct_question_ids)::text[],
    public.assessment_results.correct_question_ids
  ),
  updated_at = now()
where (
  greatest(public.assessment_results.best_pct, excluded.best_pct),
  greatest(public.assessment_results.attempts, excluded.attempts),
  case
    when public.assessment_results.passed_at is null then excluded.passed_at
    when excluded.passed_at is null then public.assessment_results.passed_at
    else least(public.assessment_results.passed_at, excluded.passed_at)
  end,
  coalesce(
    sqlc.narg(correct_question_ids)::text[],
    public.assessment_results.correct_question_ids
  )
) is distinct from (
  public.assessment_results.best_pct,
  public.assessment_results.attempts,
  public.assessment_results.passed_at,
  public.assessment_results.correct_question_ids
)
returning checkpoint_id, best_pct, attempts, passed_at, updated_at, correct_question_ids
)
select checkpoint_id, best_pct, attempts, passed_at, updated_at, correct_question_ids from upserted
union all
select checkpoint_id, best_pct, attempts, passed_at, updated_at, correct_question_ids
from public.assessment_results
where profile_id = sqlc.arg(profile_id)::uuid and checkpoint_id = sqlc.arg(checkpoint_id)
  and not exists (select 1 from upserted);

-- ---------------------------------------------------------------- study_events (activity days)

-- name: ListActivityDays :many
select coalesce(payload->>'date', '')::text as day,
       coalesce((payload->>'count')::int, 0)::int as count
from public.study_events
where profile_id = sqlc.arg(profile_id)::uuid
  and kind = 'activity_day'
order by payload->>'date' desc
limit sqlc.arg(lim);

-- name: UpsertActivityDay :one
-- Id is a deterministic UUID (profile+day) computed in Go so concurrent pushes
-- converge on the same row. Count takes the max.
insert into public.study_events (id, profile_id, kind, payload, created_at)
values (
  sqlc.arg(id)::uuid,
  sqlc.arg(profile_id)::uuid,
  'activity_day',
  jsonb_build_object('date', sqlc.arg(day)::text, 'count', sqlc.arg(count)::int),
  now()
)
on conflict (id) do update set
  payload = jsonb_build_object(
    'date', excluded.payload->>'date',
    'count', greatest(
      coalesce((public.study_events.payload->>'count')::int, 0),
      coalesce((excluded.payload->>'count')::int, 0)
    )
  )
where public.study_events.profile_id = excluded.profile_id
  and public.study_events.kind = 'activity_day'
  and public.study_events.payload->>'date' = excluded.payload->>'date'
returning coalesce(payload->>'date', '')::text as day,
          coalesce((payload->>'count')::int, 0)::int as count;


-- name: ListMemoryRoomChoices :many
select *
from public.memory_room_choices
where profile_id = sqlc.arg(profile_id)::uuid
order by updated_at desc
limit sqlc.arg(lim);

-- name: UpsertMemoryRoomChoice :one
-- Last write wins on the client's pick time, so a stale device replaying an old
-- pick cannot overwrite a newer one made elsewhere.
insert into public.memory_room_choices
  (profile_id, item_id, room_id, chosen_at)
values
  (sqlc.arg(profile_id)::uuid, sqlc.arg(item_id), sqlc.arg(room_id),
   sqlc.arg(chosen_at)::timestamptz)
on conflict (profile_id, item_id) do update set
  room_id = case
    when excluded.chosen_at >= public.memory_room_choices.chosen_at
    then excluded.room_id
    else public.memory_room_choices.room_id
  end,
  chosen_at = greatest(public.memory_room_choices.chosen_at, excluded.chosen_at),
  updated_at = now()
returning *;
