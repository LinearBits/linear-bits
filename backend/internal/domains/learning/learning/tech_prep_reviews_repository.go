package learning

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const techPrepReviewColumns = `question_id, skill_id, due, interval_days, reps, last_rating, fsrs, updated_at`

func scanTechPrepReview(row pgx.Row) (TechPrepReviewDTO, error) {
	var out TechPrepReviewDTO
	var due, updatedAt time.Time
	var raw []byte
	if err := row.Scan(
		&out.QuestionID, &out.SkillID, &due, &out.IntervalDays, &out.Reps, &out.LastRating, &raw, &updatedAt,
	); err != nil {
		return TechPrepReviewDTO{}, err
	}
	out.Due, out.UpdatedAt = due.UTC(), updatedAt.UTC()
	out.Fsrs = json.RawMessage(raw)
	return out, nil
}

func listTechPrepReviews(ctx context.Context, conn postgres.DBTX, uid pgtype.UUID) ([]TechPrepReviewDTO, error) {
	rows, err := conn.Query(ctx, `
select `+techPrepReviewColumns+`
from public.tech_prep_question_reviews
where profile_id = $1
order by due, question_id
limit $2`, uid, maxTechPrepReviewRows)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TechPrepReviewDTO{}
	for rows.Next() {
		row, err := scanTechPrepReview(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// lockTechPrepReviews serializes one learner's schedule writes, so two first
// grades of a question, or a grade and a merge, cannot overwrite each other.
func lockTechPrepReviews(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) error {
	_, err := tx.Exec(ctx,
		`select pg_advisory_xact_lock(hashtextextended('tech_prep_reviews:' || $1::uuid::text, 0))`, uid)
	return err
}

func upsertTechPrepReview(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, card TechPrepReviewDTO) error {
	_, err := tx.Exec(ctx, `
insert into public.tech_prep_question_reviews
  (profile_id, question_id, skill_id, due, interval_days, reps, last_rating, fsrs, updated_at)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
on conflict (profile_id, question_id) do update set
  skill_id = excluded.skill_id,
  due = excluded.due,
  interval_days = excluded.interval_days,
  reps = excluded.reps,
  last_rating = excluded.last_rating,
  fsrs = excluded.fsrs,
  updated_at = excluded.updated_at`,
		uid, card.QuestionID, card.SkillID, pgTime(card.Due), card.IntervalDays, card.Reps,
		card.LastRating, jsonbIn(card.Fsrs), pgTime(card.UpdatedAt))
	return err
}

func (r *Repository) ApplyTechPrepReviewGrade(
	ctx context.Context, ownerID string, grade techPrepReviewGrade,
) (TechPrepReviewDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return TechPrepReviewDTO{}, err
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return TechPrepReviewDTO{}, err
	}
	defer tx.Rollback(ctx)
	if err := lockTechPrepReviews(ctx, tx, uid); err != nil {
		return TechPrepReviewDTO{}, err
	}
	var previous *TechPrepReviewDTO
	stored, err := scanTechPrepReview(tx.QueryRow(ctx, `
select `+techPrepReviewColumns+`
from public.tech_prep_question_reviews
where profile_id = $1 and question_id = $2`, uid, grade.QuestionID))
	switch {
	case err == nil:
		previous = &stored
	case !errors.Is(err, pgx.ErrNoRows):
		return TechPrepReviewDTO{}, err
	default:
		var count int
		if err := tx.QueryRow(ctx,
			`select count(*)::int from public.tech_prep_question_reviews where profile_id = $1`, uid,
		).Scan(&count); err != nil {
			return TechPrepReviewDTO{}, err
		}
		if count >= maxTechPrepReviewRows {
			return TechPrepReviewDTO{}, ErrTechPrepReviewLimit
		}
	}
	next, changed, err := nextTechPrepReview(previous, grade)
	if err != nil || !changed {
		return next, err
	}
	if err := upsertTechPrepReview(ctx, tx, uid, next); err != nil {
		return TechPrepReviewDTO{}, err
	}
	return next, tx.Commit(ctx)
}

func (r *Repository) MergeTechPrepReviews(
	ctx context.Context, ownerID string, cards []TechPrepReviewDTO,
) ([]TechPrepReviewDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	tx, err := r.db.Pool().BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if err := lockTechPrepReviews(ctx, tx, uid); err != nil {
		return nil, err
	}
	existing, err := listTechPrepReviews(ctx, tx, uid)
	if err != nil {
		return nil, err
	}
	accepted, err := mergedTechPrepReviews(existing, cards)
	if err != nil {
		return nil, err
	}
	for _, card := range accepted {
		if err := upsertTechPrepReview(ctx, tx, uid, card); err != nil {
			return nil, err
		}
	}
	merged, err := listTechPrepReviews(ctx, tx, uid)
	if err != nil {
		return nil, err
	}
	return merged, tx.Commit(ctx)
}

// mergedTechPrepReviews returns the incoming cards that replace or extend the
// stored schedule: a question keeps whichever card records more reviews.
func mergedTechPrepReviews(existing, incoming []TechPrepReviewDTO) ([]TechPrepReviewDTO, error) {
	reps := make(map[string]int, len(existing))
	for _, card := range existing {
		reps[card.QuestionID] = card.Reps
	}
	accepted := make([]TechPrepReviewDTO, 0, len(incoming))
	total := len(existing)
	for _, card := range incoming {
		stored, known := reps[card.QuestionID]
		if known && stored >= card.Reps {
			continue
		}
		if !known {
			total++
		}
		accepted = append(accepted, card)
	}
	if total > maxTechPrepReviewRows {
		return nil, ErrTechPrepReviewLimit
	}
	return accepted, nil
}
