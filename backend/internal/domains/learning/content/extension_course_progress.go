package content

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
)

const courseProgressMappings = `with moves as (
	select previous, current from unnest($1::text[], $2::text[]) as move(previous, current)
)`

func moveCourseProgress(ctx context.Context, tx pgx.Tx, packID string, migration extensionCourseMigration) error {
	previous := make([]string, 0, len(migration.Items))
	current := make([]string, 0, len(migration.Items))
	for _, item := range migration.Items {
		previous = append(previous, item.From)
		current = append(current, item.To)
	}
	// content_version is deliberately not compared: a learner who passed a
	// built-in quiz keeps the pass and best score on its revised pack quiz.
	var invalid bool
	if err := tx.QueryRow(ctx, courseProgressMappings+`
		select exists (
			select 1 from moves
			left join public.items source on source.id = moves.previous
			left join public.items target on target.id = moves.current
			where target.extension_pack_id is distinct from $3 or target.course_id is distinct from $4
			   or target.archived_at is not null
			   or (source.id is not null and (
					source.course_id is distinct from $5 or source.extension_pack_id is not null or source.archived_at is null
					or source.kind is distinct from target.kind
			   ))
		)`, previous, current, packID, migration.CourseID, migration.SourceCourseID).Scan(&invalid); err != nil {
		return err
	}
	if invalid {
		return fmt.Errorf("source and destination items are incompatible")
	}

	draftPrevious := append([]string(nil), previous...)
	draftCurrent := append([]string(nil), current...)
	for _, draft := range migration.Drafts {
		draftPrevious = append(draftPrevious, draft.From)
		draftCurrent = append(draftCurrent, draft.To)
	}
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
	`, previous, current, migration.SourceCourseID, migration.CourseID)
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
