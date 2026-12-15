package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) ListReviews(ctx context.Context, ownerID string, limit int) ([]ReviewCardDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	// updated_at desc so GET /api/reviews?before= can page a full sync without
	// due-order cursor complexity (due-sorted reads use /api/reviews/due).
	lim := boundedRepositoryLimit(limit, maxReviewsPush)
	rows, err := r.db.Pool().Query(ctx, `
select problem_id, due, interval_days, reps, fsrs, updated_at
from public.review_schedule
where profile_id = $1::uuid
order by updated_at desc, problem_id desc
limit $2`, uid, lim)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ReviewCardDTO, 0, lim)
	for rows.Next() {
		var row postgres.ListReviewScheduleRow
		if err := rows.Scan(
			&row.ProblemID, &row.Due, &row.IntervalDays, &row.Reps, &row.Fsrs, &row.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, reviewFromRow(row))
	}
	return out, rows.Err()
}

func (r *Repository) ListReviewsPage(
	ctx context.Context, ownerID string, cursor *statePageCursor, limit int,
) ([]ReviewCardDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	params := postgres.ListReviewSchedulePageParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxReviewsPush),
	}
	if cursor != nil {
		params.HasCursor = true
		params.CursorAt = pgTime(cursor.At)
		params.CursorID = cursor.ID
	}
	rows, err := r.db.Q.ListReviewSchedulePage(ctx, params)
	if err != nil {
		return nil, err
	}
	out := make([]ReviewCardDTO, len(rows))
	for i, row := range rows {
		out[i] = reviewFromPageRow(row)
	}
	return out, nil
}

// ListReviewsBefore returns review cards older than before (keyset on updated_at).
func (r *Repository) ListReviewsBefore(
	ctx context.Context, ownerID string, before time.Time, limit int,
) ([]ReviewCardDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	lim := boundedRepositoryLimit(limit, maxReviewsPush)
	rows, err := r.db.Pool().Query(ctx, `
select problem_id, due, interval_days, reps, fsrs, updated_at
from public.review_schedule
where profile_id = $1::uuid
  and updated_at < $2::timestamptz
order by updated_at desc, problem_id desc
limit $3`, uid, before.UTC(), lim)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ReviewCardDTO, 0, lim)
	for rows.Next() {
		var row postgres.ListReviewScheduleRow
		if err := rows.Scan(
			&row.ProblemID, &row.Due, &row.IntervalDays, &row.Reps, &row.Fsrs, &row.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, reviewFromRow(row))
	}
	return out, rows.Err()
}

func (r *Repository) ListDueReviews(ctx context.Context, ownerID string, at time.Time, limit int) ([]ReviewCardDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.ListDueReviews(ctx, postgres.ListDueReviewsParams{
		ProfileID: uid,
		At:        pgTime(at),
		Lim:       boundedRepositoryLimit(limit, maxReviewsPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]ReviewCardDTO, len(rows))
	for i, row := range rows {
		out[i] = reviewFromDue(row)
	}
	return out, nil
}

func (r *Repository) LatestReviewGradeEvidence(
	ctx context.Context,
	ownerID string,
	problemID string,
) (*reviewGradeEvidence, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	return latestReviewGradeEvidence(ctx, r.db.Pool(), uid, problemID)
}

func (r *Repository) UpsertReviews(ctx context.Context, ownerID string, cards []ReviewCardDTO) ([]ReviewCardDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	out, err := upsertReviewRows(ctx, tx, uid, cards)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

func (r *Repository) ListReviewsByIDs(ctx context.Context, ownerID string, problemIDs []string) ([]ReviewCardDTO, error) {
	ids := dedupeNonEmptyStrings(problemIDs)
	if len(ids) == 0 {
		return nil, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	return listReviewsByIDs(ctx, r.db.Pool(), uid, ids)
}

// listReviewsByIDs reads the stored review cards for ids on conn.
func listReviewsByIDs(ctx context.Context, conn postgres.DBTX, uid pgtype.UUID, ids []string) ([]ReviewCardDTO, error) {
	query := `select problem_id, due, interval_days, reps, fsrs, updated_at 
	          from public.review_schedule 
	          where profile_id = $1 and problem_id = any($2)`
	rows, err := conn.Query(ctx, query, uid, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ReviewCardDTO
	for rows.Next() {
		var i postgres.ListReviewScheduleRow
		if err := rows.Scan(
			&i.ProblemID, &i.Due, &i.IntervalDays, &i.Reps, &i.Fsrs, &i.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, reviewFromRow(i))
	}
	return out, rows.Err()
}
