package learning

import (
	"context"

	"github.com/jackc/pgx/v5"
)

const courseProgressMappings = `with moves as (
	select previous, current from unnest($1::text[], $2::text[]) as move(previous, current)
)`

const itemLearnerRowsQuery = `select exists(select 1 from public.lesson_reads where item_id = $1)
	or exists(select 1 from public.assessment_results where checkpoint_id = $1)
	or exists(select 1 from public.bookmarks where item_id = $1)
	or exists(select 1 from public.learning_notes where item_id = $1)
	or exists(select 1 from public.code_drafts where item_id = $1)
	or exists(select 1 from public.course_enrollments where last_item_id = $1)`

// ItemHasLearnerRowsTx reports whether any learning-owned progress row still
// references itemID.
func ItemHasLearnerRowsTx(ctx context.Context, tx pgx.Tx, itemID string) (bool, error) {
	var held bool
	err := tx.QueryRow(ctx, itemLearnerRowsQuery, itemID).Scan(&held)
	return held, err
}

// MoveCourseProgressTx moves learner progress, tombstones, drafts, reads,
// assessments, bookmarks, notes, and enrollments across a course migration.
func MoveCourseProgressTx(
	ctx context.Context,
	tx pgx.Tx,
	previous, current []string,
	draftPrevious, draftCurrent []string,
	sourceCourseID, targetCourseID string,
) error {
	for _, statement := range courseProgressDraftUpdates {
		if _, err := tx.Exec(ctx, courseProgressMappings+statement, draftPrevious, draftCurrent); err != nil {
			return err
		}
	}
	for _, statement := range courseProgressItemUpdates {
		if _, err := tx.Exec(ctx, courseProgressMappings+statement, previous, current); err != nil {
			return err
		}
	}
	_, err := tx.Exec(ctx, courseProgressMappings+`, moved as (
		delete from public.course_enrollments where course_id = $3 returning *
	)
	insert into public.course_enrollments (profile_id, course_id, enrolled_at, last_item_id, progress, completed_at, updated_at)
	select moved.profile_id, $4, moved.enrolled_at, moves.current, moved.progress, moved.completed_at, moved.updated_at
	from moved left join moves on moves.previous = moved.last_item_id
	on conflict (profile_id, course_id) do update set
		enrolled_at = least(course_enrollments.enrolled_at, excluded.enrolled_at),
		last_item_id = case when excluded.updated_at > course_enrollments.updated_at and excluded.last_item_id is not null
			then excluded.last_item_id else coalesce(course_enrollments.last_item_id, excluded.last_item_id) end,
		progress = greatest(course_enrollments.progress, excluded.progress),
		completed_at = least(course_enrollments.completed_at, excluded.completed_at),
		updated_at = greatest(course_enrollments.updated_at, excluded.updated_at)
	`, previous, current, sourceCourseID, targetCourseID)
	return err
}

// RenameCourseItemsTx renames learner progress rows and enrollment last_item_id
// pointers within courseID.
func RenameCourseItemsTx(
	ctx context.Context,
	tx pgx.Tx,
	previous, current []string,
	draftPrevious, draftCurrent []string,
	courseID string,
) error {
	for _, statement := range courseProgressDraftUpdates {
		if _, err := tx.Exec(ctx, courseProgressMappings+statement, draftPrevious, draftCurrent); err != nil {
			return err
		}
	}
	for _, statement := range courseProgressItemUpdates {
		if _, err := tx.Exec(ctx, courseProgressMappings+statement, previous, current); err != nil {
			return err
		}
	}
	_, err := tx.Exec(ctx, courseProgressMappings+`
		update public.course_enrollments set last_item_id = moves.current
		from moves where course_enrollments.course_id = $3 and course_enrollments.last_item_id = moves.previous`,
		previous, current, courseID)
	return err
}

var courseProgressDraftUpdates = []string{
	`, moved as (
		delete from public.learning_sync_tombstones old using moves where old.item_id = moves.previous
		and old.collection in ('read', 'note', 'draft')
		returning old.*, moves.current
	)
	insert into public.learning_sync_tombstones (profile_id, collection, item_id, variant, deleted_at)
	select profile_id, collection, current, variant, deleted_at from moved
	on conflict (profile_id, collection, item_id, variant) do update set
		deleted_at = greatest(learning_sync_tombstones.deleted_at, excluded.deleted_at)`,
	`, moved as (
		delete from public.code_drafts old using moves where old.item_id = moves.previous
		returning old.*, moves.current
	)
	insert into public.code_drafts (profile_id, item_id, language, code, updated_at)
	select profile_id, current, language, code, updated_at from moved
	where not exists (
		select 1 from public.learning_sync_tombstones t where t.profile_id = moved.profile_id
		  and t.item_id = moved.current and t.collection = 'draft' and t.variant = moved.language and t.deleted_at >= moved.updated_at
	)
	on conflict (profile_id, item_id, language) do update set code = excluded.code, updated_at = excluded.updated_at
	where excluded.updated_at > code_drafts.updated_at`,
}

var courseProgressItemUpdates = []string{
	`, moved as (
		delete from public.lesson_reads old using moves where old.item_id = moves.previous
		returning old.*, moves.current
	)
	insert into public.lesson_reads (profile_id, item_id, read_at)
	select profile_id, current, read_at from moved
	where not exists (
		select 1 from public.learning_sync_tombstones t where t.profile_id = moved.profile_id
		  and t.item_id = moved.current and t.collection = 'read' and t.variant = '' and t.deleted_at >= moved.read_at
	)
	on conflict (profile_id, item_id) do update set read_at = least(lesson_reads.read_at, excluded.read_at)`,
	`, moved as (
		delete from public.assessment_results old using moves where old.checkpoint_id = moves.previous
		returning old.*, moves.current
	)
	insert into public.assessment_results (profile_id, checkpoint_id, best_pct, attempts, passed_at, correct_question_ids, updated_at)
	select profile_id, current, best_pct, attempts, passed_at, correct_question_ids, updated_at from moved
	on conflict (profile_id, checkpoint_id) do update set
		best_pct = greatest(assessment_results.best_pct, excluded.best_pct),
		attempts = greatest(assessment_results.attempts, excluded.attempts),
		passed_at = least(assessment_results.passed_at, excluded.passed_at),
		correct_question_ids = case when excluded.updated_at > assessment_results.updated_at
			then excluded.correct_question_ids else assessment_results.correct_question_ids end,
		updated_at = greatest(assessment_results.updated_at, excluded.updated_at)`,
	`, moved as (
		delete from public.bookmarks old using moves where old.item_id = moves.previous
		returning old.*, moves.current
	)
	insert into public.bookmarks (profile_id, item_id, created_at)
	select profile_id, current, created_at from moved
	on conflict (profile_id, item_id) do update set created_at = least(bookmarks.created_at, excluded.created_at)`,
	`, moved as (
		delete from public.learning_notes old using moves where old.item_id = moves.previous
		returning old.*, moves.current
	)
	insert into public.learning_notes (profile_id, item_id, kind, body, updated_at, archived_at)
	select profile_id, current, kind, body, updated_at, archived_at from moved
	where not exists (
		select 1 from public.learning_sync_tombstones t where t.profile_id = moved.profile_id
		  and t.item_id = moved.current and t.collection = 'note' and t.variant = moved.kind and t.deleted_at >= moved.updated_at
	)
	on conflict (profile_id, item_id, kind) do update set body = excluded.body, updated_at = excluded.updated_at
	where excluded.updated_at > learning_notes.updated_at`,
}
