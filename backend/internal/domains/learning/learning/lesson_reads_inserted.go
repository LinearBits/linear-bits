package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
)

// insertedLessonRead is a read a push stored for the first time, with the
// course its reading belongs to ("" when the item names none).
type insertedLessonRead struct {
	ItemID   string
	CourseID string
}

// readInsertReporter upserts reads like Store.UpsertReads and also reports
// which of them the push inserted. PUT /api/reads announces LessonCompleted and
// records the learner's activity day for those only: the client mirrors its
// whole read set, so announcing every row re-published the learner's history
// on every sync (gap analysis B4). A store without it announces nothing.
type readInsertReporter interface {
	UpsertReadsReportingInserted(ctx context.Context, ownerID string, items []LessonReadDTO) ([]LessonReadDTO, []insertedLessonRead, error)
}

func (r *Repository) UpsertReadsReportingInserted(
	ctx context.Context, ownerID string, items []LessonReadDTO,
) ([]LessonReadDTO, []insertedLessonRead, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, nil, err
	}
	args := make([]sqlcgen.UpsertLessonReadParams, 0, len(items))
	for _, it := range items {
		if it.ItemID == "" {
			continue
		}
		readAt := it.ReadAt
		if readAt.IsZero() {
			readAt = time.Now().UTC()
		}
		args = append(args, sqlcgen.UpsertLessonReadParams{ProfileID: uid, ItemID: it.ItemID, ReadAt: pgTime(readAt)})
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	rows, err := sqlcgen.UpsertLessonReadBatch(ctx, tx, args)
	if err != nil {
		return nil, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	merged := make([]LessonReadDTO, len(rows))
	var inserted []insertedLessonRead
	for i, row := range rows {
		merged[i] = lessonReadFromUpsert(row)
		if row.Inserted {
			inserted = append(inserted, insertedLessonRead{ItemID: row.ItemID, CourseID: row.CourseID})
		}
	}
	return merged, inserted, nil
}

var _ readInsertReporter = (*Repository)(nil)
