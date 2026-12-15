package learning

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
	fsrs "github.com/open-spaced-repetition/go-fsrs/v4"
)

// memoryHouseProblemPrefix marks the retired Memory House loci. Their review
// and progress rows were written only by the removed memory-attempt endpoint,
// so sync, import and grade still refuse the ids rather than let a client
// write them.
const memoryHouseProblemPrefix = "memory-house:"

func isMemoryHouseProblemID(problemID string) bool {
	return strings.HasPrefix(strings.TrimSpace(problemID), memoryHouseProblemPrefix)
}

// persistedMemoryFSRSCard is the server's stored FSRS card shape
// (review_schedule.fsrs), snake_case like ts-fsrs.
type persistedMemoryFSRSCard struct {
	Due           time.Time  `json:"due"`
	Stability     float64    `json:"stability"`
	Difficulty    float64    `json:"difficulty"`
	ElapsedDays   int        `json:"elapsed_days"`
	ScheduledDays uint64     `json:"scheduled_days"`
	LearningSteps int        `json:"learning_steps"`
	Reps          uint64     `json:"reps"`
	Lapses        uint64     `json:"lapses"`
	State         fsrs.State `json:"state"`
	LastReview    *time.Time `json:"last_review,omitempty"`
}

const minFSRSStability = 0.001

func validateDecodedFSRSCard(card fsrs.Card) error {
	if card.Due.IsZero() || card.State < fsrs.New || card.State > fsrs.Relearning {
		return errors.New("stored memory review has invalid fsrs state")
	}
	if math.IsNaN(card.Stability) || math.IsInf(card.Stability, 0) ||
		math.IsNaN(card.Difficulty) || math.IsInf(card.Difficulty, 0) {
		return errors.New("stored memory review has non-finite fsrs parameters")
	}
	if card.State != fsrs.New && (card.Stability < minFSRSStability || card.Difficulty < 1.0 || card.Difficulty > 10.0) {
		return errors.New("stored memory review violates fsrs parameter bounds")
	}
	return nil
}

func decodeMemoryFSRSCard(raw json.RawMessage) (fsrs.Card, error) {
	if len(raw) == 0 || len(raw) > 65_536 {
		return fsrs.Card{}, errors.New("stored memory review has invalid fsrs state")
	}
	var keys map[string]json.RawMessage
	if err := json.Unmarshal(raw, &keys); err != nil {
		return fsrs.Card{}, fmt.Errorf("decode stored memory review: %w", err)
	}
	if _, snakeCase := keys["due"]; !snakeCase {
		var native fsrs.Card
		if err := json.Unmarshal(raw, &native); err != nil || native.Due.IsZero() {
			return fsrs.Card{}, errors.New("stored memory review has invalid fsrs due date")
		}
		if err := validateDecodedFSRSCard(native); err != nil {
			return fsrs.Card{}, err
		}
		return native, nil
	}
	var stored persistedMemoryFSRSCard
	if err := json.Unmarshal(raw, &stored); err != nil {
		return fsrs.Card{}, fmt.Errorf("decode stored memory review: %w", err)
	}
	if stored.Due.IsZero() {
		return fsrs.Card{}, errors.New("stored memory review has invalid fsrs due date")
	}
	card := fsrs.Card{
		Due: stored.Due.UTC(), Stability: stored.Stability, Difficulty: stored.Difficulty,
		ScheduledDays: stored.ScheduledDays, Reps: stored.Reps, Lapses: stored.Lapses,
		State: stored.State, RemainingSteps: stored.LearningSteps,
	}
	if stored.LastReview != nil {
		card.LastReview = stored.LastReview.UTC()
	}
	if err := validateDecodedFSRSCard(card); err != nil {
		return fsrs.Card{}, err
	}
	return card, nil
}

func memoryReviewFromFSRS(
	base ReviewCardDTO,
	card fsrs.Card,
	now time.Time,
) (ReviewCardDTO, error) {
	elapsedDays := 0
	if !card.LastReview.IsZero() && now.After(card.LastReview) {
		elapsedDays = int(now.Sub(card.LastReview).Hours() / 24)
	}
	var lastReview *time.Time
	if !card.LastReview.IsZero() {
		value := card.LastReview.UTC()
		lastReview = &value
	}
	raw, err := json.Marshal(persistedMemoryFSRSCard{
		Due: card.Due.UTC(), Stability: card.Stability, Difficulty: card.Difficulty,
		ElapsedDays: elapsedDays, ScheduledDays: card.ScheduledDays,
		LearningSteps: card.RemainingSteps, Reps: card.Reps, Lapses: card.Lapses,
		State: card.State, LastReview: lastReview,
	})
	if err != nil {
		return ReviewCardDTO{}, err
	}
	base.Due = card.Due.UTC()
	base.IntervalDays = int(card.ScheduledDays)
	base.Reps = int(card.Reps)
	base.Fsrs = raw
	return base, nil
}

func upsertAuthoritativeMemoryReview(
	ctx context.Context,
	conn postgres.DBTX,
	uid pgtype.UUID,
	card ReviewCardDTO,
) (ReviewCardDTO, error) {
	var due, updatedAt pgtype.Timestamptz
	var intervalDays, reps int32
	var raw []byte
	err := conn.QueryRow(ctx, `
insert into public.review_schedule
  (profile_id, problem_id, due, interval_days, reps, fsrs, updated_at)
values ($1, $2, $3, $4, $5, $6, now())
on conflict (profile_id, problem_id) do update set
  due = excluded.due,
  interval_days = excluded.interval_days,
  reps = excluded.reps,
  fsrs = excluded.fsrs,
  updated_at = now()
returning due, interval_days, reps, fsrs, updated_at`,
		uid, card.ProblemID, pgTime(card.Due), int32(card.IntervalDays), int32(card.Reps), jsonbIn(card.Fsrs),
	).Scan(&due, &intervalDays, &reps, &raw, &updatedAt)
	if err != nil {
		return ReviewCardDTO{}, err
	}
	if !due.Valid || !updatedAt.Valid {
		return ReviewCardDTO{}, errors.New("saved memory review has invalid timestamps")
	}
	return ReviewCardDTO{
		ProblemID: card.ProblemID, Due: due.Time.UTC(), IntervalDays: int(intervalDays),
		Reps: int(reps), Fsrs: jsonbOut(raw), UpdatedAt: updatedAt.Time.UTC(),
	}, nil
}
