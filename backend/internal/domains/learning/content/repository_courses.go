package content

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// ---- Courses ----

func (r *Repository) ArchiveCourse(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.db.Q.WithTx(tx)

	n, err := qtx.ArchiveCourse(ctx, id)
	if err != nil {
		return false, err
	}
	if n == 0 {
		return false, nil
	}
	if _, err := qtx.ArchiveTopicsByCourse(ctx, id); err != nil {
		return false, err
	}
	if _, err := qtx.ArchiveItemsByCourse(ctx, id); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

// UnarchiveCourse restores a course and the topics and items ArchiveCourse
// took down with it (see unarchiveCascadeSQL).
func (r *Repository) UnarchiveCourse(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	return r.unarchiveWithCascade(ctx, id,
		`select 1 from public.courses where id = $1 and archived_at is not null for update`,
		[]string{unarchiveCourseTopicsSQL, unarchiveCourseItemsSQL},
		func(q *postgres.Queries) (int64, error) { return q.UnarchiveCourse(ctx, id) })
}

// Restoring a course or topic brings back the topics and items its archive
// took down. One transaction stamps every row it archives with the same now(),
// so a child whose archived_at equals the parent's was archived with it; one
// archived on its own keeps its older stamp and stays archived. These run
// while the parent is still archived: its stamp is the evidence. Items lock in
// global id order (collate "C"), like every multi-item writer.
const (
	unarchiveCourseTopicsSQL = `
update public.topics t set archived_at = null
from public.courses c
where c.id = $1 and t.course_id = c.id and t.archived_at = c.archived_at`
	unarchiveCourseItemsSQL = `
update public.items set archived_at = null, updated_at = now()
where id in (
  select l.id from public.items l
  join public.courses c on c.id = l.course_id
  where c.id = $1 and l.archived_at = c.archived_at
  order by l.id collate "C"
  for update of l
)`
	unarchiveTopicItemsSQL = `
update public.items set archived_at = null, updated_at = now()
where id in (
  select l.id from public.items l
  join public.topics t on t.id = l.topic_id
  where t.id = $1 and l.archived_at = t.archived_at
  order by l.id collate "C"
  for update of l
)`
)

// unarchiveWithCascade locks the archived parent (lockSQL), restores its
// cascaded children, then the parent itself, in one transaction.
func (r *Repository) unarchiveWithCascade(ctx context.Context, id, lockSQL string, cascades []string,
	restore func(*postgres.Queries) (int64, error),
) (bool, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	var one int
	err = tx.QueryRow(ctx, lockSQL, id).Scan(&one)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	for _, sql := range cascades {
		if _, err := tx.Exec(ctx, sql, id); err != nil {
			return false, err
		}
	}
	n, err := restore(r.db.Q.WithTx(tx))
	if err != nil || n == 0 {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

func (r *Repository) DeleteCourse(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	n, err := r.db.Q.DeleteCourse(ctx, id)
	return n > 0, err
}

// ---- Topics ----

func (r *Repository) UpdateTopic(ctx context.Context, id string, in TopicInput) (*ContentTopic, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	row, err := r.db.Q.WithTx(tx).UpdateTopic(ctx, postgres.UpdateTopicParams{
		ID:        id,
		Title:     database.OptionalText(nullableStr(in.Title)),
		Summary:   database.OptionalText(in.Summary),
		SortOrder: optionalInt32(in.SortOrder),
		CourseID:  database.OptionalText(nullableStr(in.CourseID)),
	})
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	// Items carry their own course_id; moving a topic must carry its items
	// along or the catalog tree strands them under the old course.
	if _, err := tx.Exec(ctx,
		`update public.items set course_id = $1, updated_at = now()
where id in (
  select id from public.items where topic_id = $2 and course_id <> $1
  order by id collate "C" for update
)`,
		row.CourseID, row.ID,
	); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &ContentTopic{
		ID: row.ID, Title: row.Title, Summary: row.Summary,
		SortOrder: int(row.SortOrder), Archived: row.Archived, Items: []ContentItem{},
	}, nil
}

func (r *Repository) ArchiveTopic(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	qtx := r.db.Q.WithTx(tx)

	n, err := qtx.ArchiveTopic(ctx, id)
	if err != nil {
		return false, err
	}
	if n == 0 {
		return false, nil
	}
	if _, err := qtx.ArchiveItemsByTopic(ctx, pgtype.Text{String: id, Valid: true}); err != nil {
		return false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

// UnarchiveTopic restores a topic and the items ArchiveTopic took down with it.
func (r *Repository) UnarchiveTopic(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	return r.unarchiveWithCascade(ctx, id,
		`select 1 from public.topics where id = $1 and archived_at is not null for update`,
		[]string{unarchiveTopicItemsSQL},
		func(q *postgres.Queries) (int64, error) { return q.UnarchiveTopic(ctx, id) })
}

func (r *Repository) DeleteTopic(ctx context.Context, id string) (bool, error) {
	defer r.cache.invalidateCatalog()
	n, err := r.db.Q.DeleteTopic(ctx, id)
	return n > 0, err
}
