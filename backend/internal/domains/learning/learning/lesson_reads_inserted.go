package learning

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// insertedLessonRead is a read a push stored for the first time, with the
// course its reading belongs to ("" when the item names none).
type insertedLessonRead struct {
	ItemID   string
	CourseID string
}

type readInsertReporter interface {
	UpsertReadsReportingInserted(ctx context.Context, ownerID string, items []LessonReadDTO) ([]LessonReadDTO, []insertedLessonRead, error)
}

func (r *Repository) loadReadItemMeta(ctx context.Context, items []LessonReadDTO) (map[string]ItemVersionCourseInfo, error) {
	ids := make([]string, 0, len(items))
	for _, it := range items {
		if it.ItemID != "" {
			ids = append(ids, it.ItemID)
		}
	}
	if len(ids) == 0 {
		return map[string]ItemVersionCourseInfo{}, nil
	}
	if r.catalog == nil {
		return nil, errors.New("learning catalog port not configured")
	}
	return r.catalog.ItemVersionsAndCourses(ctx, ids)
}

func (r *Repository) UpsertReadsReportingInserted(
	ctx context.Context, ownerID string, items []LessonReadDTO,
) ([]LessonReadDTO, []insertedLessonRead, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, nil, err
	}
	meta, err := r.loadReadItemMeta(ctx, items)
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
		var ver pgtype.Text
		if info, ok := meta[it.ItemID]; ok {
			ver = pgtype.Text{String: info.ContentVersion, Valid: true}
		}
		args = append(args, sqlcgen.UpsertLessonReadParams{
			ProfileID:      uid,
			ItemID:         it.ItemID,
			ReadAt:         pgTime(readAt),
			ContentVersion: ver,
		})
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
			inserted = append(inserted, insertedLessonRead{ItemID: row.ItemID, CourseID: meta[row.ItemID].CourseID})
		}
	}
	return merged, inserted, nil
}

var _ readInsertReporter = (*Repository)(nil)
