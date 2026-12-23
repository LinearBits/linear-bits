package content

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
)

const courseProgressMappings = `with moves as (
	select previous, current from unnest($1::text[], $2::text[]) as move(previous, current)
)`

func moveCourseProgress(ctx context.Context, tx pgx.Tx, packID string, migration extensionCourseMigration, migrator CourseProgressMigrator) error {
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
	if migrator == nil {
		return fmt.Errorf("course progress migrator unavailable")
	}

	draftPrevious := append([]string(nil), previous...)
	draftCurrent := append([]string(nil), current...)
	for _, draft := range migration.Drafts {
		draftPrevious = append(draftPrevious, draft.From)
		draftCurrent = append(draftCurrent, draft.To)
	}
	return migrator.MoveCourseProgressTx(
		ctx, tx,
		previous, current,
		draftPrevious, draftCurrent,
		migration.SourceCourseID, migration.CourseID,
	)
}
