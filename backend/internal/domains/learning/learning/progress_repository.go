package learning

import (
	"context"
	"math"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

func (r *Repository) ListProgress(ctx context.Context, ownerID string, limit int) ([]ProblemProgressDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.ListProblemProgress(ctx, postgres.ListProblemProgressParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxProgressPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]ProblemProgressDTO, len(rows))
	for i, row := range rows {
		out[i] = progressFromRow(row)
	}
	return out, nil
}

func (r *Repository) ListProgressPage(
	ctx context.Context, ownerID string, cursor *statePageCursor, limit int,
) ([]ProblemProgressDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	params := postgres.ListProblemProgressPageParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxProgressPush),
	}
	if cursor != nil {
		params.HasCursor = true
		params.CursorAt = pgTime(cursor.At)
		params.CursorID = cursor.ID
	}
	rows, err := r.db.Q.ListProblemProgressPage(ctx, params)
	if err != nil {
		return nil, err
	}
	out := make([]ProblemProgressDTO, len(rows))
	for i, row := range rows {
		out[i] = progressFromPageRow(row)
	}
	return out, nil
}

// ListProgressBefore returns progress rows older than before (keyset on updated_at).
// Used by GET /api/progress?before= for incremental hub sync without a 5k payload.
func (r *Repository) ListProgressBefore(
	ctx context.Context, ownerID string, before time.Time, limit int,
) ([]ProblemProgressDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	lim := boundedRepositoryLimit(limit, maxProgressPush)
	rows, err := r.db.Pool().Query(ctx, `
select problem_id, attempts, correct, streak, best_streak, mastered,
       run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels
from public.problem_progress
where profile_id = $1::uuid
  and updated_at < $2::timestamptz
order by updated_at desc, problem_id desc
limit $3`, uid, before.UTC(), lim)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ProblemProgressDTO, 0, lim)
	for rows.Next() {
		var row postgres.ListProblemProgressRow
		if err := rows.Scan(
			&row.ProblemID,
			&row.Attempts,
			&row.Correct,
			&row.Streak,
			&row.BestStreak,
			&row.Mastered,
			&row.RunPassed,
			&row.RunPassedVersion,
			&row.RunPassedAt,
			&row.LastAttemptAt,
			&row.UpdatedAt,
			&row.DojoLevels,
		); err != nil {
			return nil, err
		}
		out = append(out, progressFromRow(row))
	}
	return out, rows.Err()
}

func (r *Repository) UpsertProgress(ctx context.Context, ownerID string, items []ProblemProgressDTO) ([]ProblemProgressDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	out, err := upsertProgressRows(ctx, tx, uid, items)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return out, nil
}

// InsertAttempts persists every attempt whose id is new or an exact replay, and
// returns the ids it could not accept — an id already stored against different
// data, which no retry can resolve.
//
// Rejecting the whole batch for one such id was the expensive part: the client
// reads the resulting 409 as non-retryable and erases every event in the batch,
// so one stale id cost a learner up to a hundred unsent attempts. Accepted rows
// commit regardless.
func (r *Repository) InsertAttempts(ctx context.Context, ownerID string, items []AttemptDTO) ([]string, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	if len(items) == 0 {
		return nil, nil
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	args := make([]postgres.InsertProblemAttemptParams, 0, len(items))
	ids := make([]string, 0, len(items))
	for _, it := range items {
		aid, err := database.ParseUUID(it.ID)
		if err != nil {
			continue // skip a malformed client id rather than fail the whole batch
		}
		if it.DurationMs != nil && (*it.DurationMs < 0 || *it.DurationMs > math.MaxInt32) {
			continue
		}
		args = append(args, postgres.InsertProblemAttemptParams{
			ID:         aid,
			ProfileID:  uid,
			ProblemID:  it.ProblemID,
			Kind:       it.Kind,
			Correct:    it.Correct,
			DurationMs: pgInt4Ptr(it.DurationMs),
			Detail:     jsonbIn(it.Detail),
		})
		ids = append(ids, it.ID)
	}
	if len(args) == 0 {
		return nil, ErrNoValidAttempts
	}
	accepted, err := postgres.InsertProblemAttemptBatch(ctx, tx, args)
	if err != nil {
		return nil, err
	}
	var conflicted []string
	for i, ok := range accepted {
		if !ok && i < len(ids) {
			conflicted = append(conflicted, ids[i])
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return conflicted, nil
}

func (r *Repository) ListMistakes(ctx context.Context, ownerID string, limit int) ([]AttemptDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Q.ListRecentMistakes(ctx, postgres.ListRecentMistakesParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxMistakesPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]AttemptDTO, len(rows))
	for i, row := range rows {
		out[i] = mistakeFromRow(row)
	}
	return out, nil
}

func (r *Repository) ListMistakesPage(
	ctx context.Context, ownerID string, cursor *statePageCursor, limit int,
) ([]AttemptDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	params := postgres.ListRecentMistakesPageParams{
		ProfileID: uid,
		Lim:       boundedRepositoryLimit(limit, maxMistakesPush),
	}
	if cursor != nil {
		cursorID, err := database.ParseUUID(cursor.ID)
		if err != nil {
			return nil, err
		}
		params.HasCursor = true
		params.CursorAt = pgTime(cursor.At)
		params.CursorID = cursorID
	}
	rows, err := r.db.Q.ListRecentMistakesPage(ctx, params)
	if err != nil {
		return nil, err
	}
	out := make([]AttemptDTO, len(rows))
	for i, row := range rows {
		out[i] = mistakeFromPageRow(row)
	}
	return out, nil
}

// ListMistakesBefore returns failing attempts older than before (keyset on created_at).
func (r *Repository) ListMistakesBefore(
	ctx context.Context, ownerID string, before time.Time, limit int,
) ([]AttemptDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	lim := boundedRepositoryLimit(limit, maxMistakesPush)
	rows, err := r.db.Pool().Query(ctx, `
select id::text as id, problem_id, kind, correct, duration_ms,
  jsonb_strip_nulls(jsonb_build_object(
    'prompt', nullif(coalesce(detail->>'prompt', detail#>>'{learningEvent,prompt}'), ''),
    'picked', nullif(coalesce(detail->>'picked', detail#>>'{learningEvent,picked}'), ''),
    'answer', nullif(coalesce(detail->>'answer', detail#>>'{learningEvent,answer}'), '')
  )) as detail,
  created_at
from public.problem_attempts
where profile_id = $1::uuid and correct = false
  and coalesce(detail#>>'{learningEvent,recommendationAction}', '') = ''
  and created_at < $2::timestamptz
order by created_at desc, id desc
limit $3`, uid, before.UTC(), lim)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]AttemptDTO, 0, lim)
	for rows.Next() {
		var row postgres.ListRecentMistakesRow
		if err := rows.Scan(
			&row.ID, &row.ProblemID, &row.Kind, &row.Correct,
			&row.DurationMs, &row.Detail, &row.CreatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, mistakeFromRow(row))
	}
	return out, rows.Err()
}

// CountDojoProgress is how many dojo:<gameId> aggregate rows the account holds.
// PUT /api/progress compares it with maxDojoProgressRows before admitting new
// ones. The primary key leads with profile_id, so this reads one account's rows.
func (r *Repository) CountDojoProgress(ctx context.Context, ownerID string) (int, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return 0, err
	}
	var n int
	if err := r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.problem_progress
where profile_id = $1 and problem_id like 'dojo:%'`, uid).Scan(&n); err != nil {
		return 0, err
	}
	return n, nil
}

func (r *Repository) ListProgressByIDs(ctx context.Context, ownerID string, problemIDs []string) ([]ProblemProgressDTO, error) {
	ids := dedupeNonEmptyStrings(problemIDs)
	if len(ids) == 0 {
		return nil, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	return listProgressByIDs(ctx, r.db.Pool(), uid, ids)
}

// listProgressByIDs reads the stored progress rows for ids on conn (a pool or
// the guest-import transaction).
func listProgressByIDs(ctx context.Context, conn postgres.DBTX, uid pgtype.UUID, ids []string) ([]ProblemProgressDTO, error) {
	query := `select problem_id, attempts, correct, streak, best_streak, mastered, run_passed, run_passed_version, run_passed_at, last_attempt_at, updated_at, dojo_levels
	          from public.problem_progress 
	          where profile_id = $1 and problem_id = any($2)`
	rows, err := conn.Query(ctx, query, uid, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ProblemProgressDTO
	for rows.Next() {
		// Same row shape and normalization (UTC timestamps) as every other
		// progress reader: these rows are echoed in the same response.
		var i postgres.ListProblemProgressRow
		if err := rows.Scan(
			&i.ProblemID, &i.Attempts, &i.Correct, &i.Streak, &i.BestStreak,
			&i.Mastered, &i.RunPassed, &i.RunPassedVersion, &i.RunPassedAt,
			&i.LastAttemptAt, &i.UpdatedAt, &i.DojoLevels,
		); err != nil {
			return nil, err
		}
		out = append(out, progressFromRow(i))
	}
	return out, rows.Err()
}
