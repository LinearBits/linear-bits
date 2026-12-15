package learning

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

// Accepts either a catalog item id or a content problem id — review cards and
// client grades historically keyed either identifier.
const reviewGradeEligibleProblemSQL = `
select exists (
  select 1
  from public.items i
  join public.courses c on c.id = i.course_id and c.archived_at is null
  join public.problems p on p.id = i.problem_id and p.archived_at is null
  left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id
  where (i.id = $1 or i.problem_id = $1) and i.kind = 'problem'
    and i.archived_at is null and i.published_at is not null
    and (i.topic_id is null or (t.id is not null and t.archived_at is null))
)`

const insertReviewGradeAttemptSQL = `
insert into public.problem_attempts
  (id, profile_id, problem_id, kind, correct, detail)
values ($1, $2, $3, 'learning_event', $4, $5::jsonb)
on conflict (id) do nothing`

// maxFirstReviewGradesPerDay caps the grades per UTC day that start a card's
// grade history. A first grade is never due-checked (there is no schedule to
// check it against), so without a cap a client could open any number of cards
// at once and re-grade each the moment it fell due.
const maxFirstReviewGradesPerDay = 30

// firstReviewGradesTodaySQL counts today's first grades ($2 is the UTC day).
const firstReviewGradesTodaySQL = `
select count(*)
from public.problem_attempts
where profile_id = $1 and kind = 'learning_event' and created_at >= $2
  and detail #> '{fsrsGrade,first}' = 'true'::jsonb`

// checkFirstReviewGradeCap refuses a first grade once today's are spent. The
// per-profile lock makes the count and the insert that follows one step.
func checkFirstReviewGradeCap(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, now time.Time) error {
	if _, err := tx.Exec(ctx, `
select pg_advisory_xact_lock(hashtextextended('review-first-grades' || chr(31) || $1::uuid::text, 0))`,
		uid); err != nil {
		return err
	}
	var today int
	if err := tx.QueryRow(ctx, firstReviewGradesTodaySQL, uid, utcDay(now)).Scan(&today); err != nil {
		return err
	}
	if today >= maxFirstReviewGradesPerDay {
		return ErrReviewFirstGradeCap
	}
	return nil
}

// ApplyReviewGrade stores one grade atomically. It returns the learning_event
// attempt it stored, or nil when the grade was a replay of a stored one.
func (r *Repository) ApplyReviewGrade(
	ctx context.Context,
	ownerID string,
	command reviewGradeCommand,
) (ReviewCardDTO, *AttemptDTO, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	if command.Now.IsZero() {
		command.Now = time.Now().UTC()
	}
	if command.RatedAt.IsZero() {
		command.RatedAt = command.Now
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// Serialize the first grade too: SELECT FOR UPDATE cannot lock a review row
	// that does not exist yet, while the transaction-scoped advisory lock can.
	if _, err := tx.Exec(ctx, `
select pg_advisory_xact_lock(
  hashtextextended($1::uuid::text || chr(31) || $2::text, 0)
)`,
		uid, command.ProblemID,
	); err != nil {
		return ReviewCardDTO{}, nil, err
	}
	var eligible bool
	if err := tx.QueryRow(ctx, reviewGradeEligibleProblemSQL, command.ProblemID).Scan(&eligible); err != nil {
		return ReviewCardDTO{}, nil, err
	}
	if !eligible {
		return ReviewCardDTO{}, nil, ErrReviewGradeItem
	}

	previous, err := lockedReviewCard(ctx, tx, uid, command.ProblemID)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	evidence, err := latestReviewGradeEvidence(ctx, tx, uid, command.ProblemID)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	command.RatedAt = boundedReviewGradeRatedAt(command.RatedAt, command.Now, evidence)
	card, replay, err := resolveReviewGrade(previous, evidence, command)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	if replay {
		return card, nil, nil
	}
	command.First = evidence == nil
	if command.First {
		if err := checkFirstReviewGradeCap(ctx, tx, uid, command.Now); err != nil {
			return ReviewCardDTO{}, nil, err
		}
	}

	attempt, err := reviewGradeAttempt(ownerID, command, card)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	attemptID, err := database.ParseUUID(attempt.ID)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	tag, err := tx.Exec(ctx, insertReviewGradeAttemptSQL,
		attemptID, uid, attempt.ProblemID, attempt.Correct, jsonbIn(attempt.Detail),
	)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	if tag.RowsAffected() != 1 {
		return ReviewCardDTO{}, nil, ErrReviewGradeConflict
	}

	stored, err := upsertAuthoritativeMemoryReview(ctx, tx, uid, card)
	if err != nil {
		return ReviewCardDTO{}, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return ReviewCardDTO{}, nil, err
	}
	return stored, &attempt, nil
}

func lockedReviewCard(
	ctx context.Context,
	conn postgres.DBTX,
	uid pgtype.UUID,
	problemID string,
) (*ReviewCardDTO, error) {
	var (
		card               ReviewCardDTO
		due, updated       pgtype.Timestamptz
		intervalDays, reps int32
		fsrs               []byte
	)
	err := conn.QueryRow(ctx, `
select problem_id, due, interval_days, reps, fsrs, updated_at
from public.review_schedule
where profile_id = $1 and problem_id = $2
for update`, uid, problemID).Scan(
		&card.ProblemID, &due, &intervalDays, &reps, &fsrs, &updated,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	card.Due = utc(due)
	card.IntervalDays = int(intervalDays)
	card.Reps = int(reps)
	card.Fsrs = jsonbOut(fsrs)
	card.UpdatedAt = utc(updated)
	return &card, nil
}

func latestReviewGradeEvidence(
	ctx context.Context,
	conn postgres.DBTX,
	uid pgtype.UUID,
	problemID string,
) (*reviewGradeEvidence, error) {
	var (
		raw        []byte
		recordedAt pgtype.Timestamptz
	)
	err := conn.QueryRow(ctx, `
select detail, created_at
from public.problem_attempts
where profile_id = $1 and problem_id = $2 and kind = 'learning_event'
  and detail ? 'fsrsGrade'
order by created_at desc, id desc
limit 1`, uid, problemID).Scan(&raw, &recordedAt)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var detail struct {
		Grade struct {
			Rating       int             `json:"rating"`
			RatedAt      string          `json:"ratedAt"`
			Due          string          `json:"due"`
			Reps         int             `json:"reps"`
			IntervalDays int             `json:"interval"`
			Fsrs         json.RawMessage `json:"fsrs"`
		} `json:"fsrsGrade"`
	}
	if err := json.Unmarshal(raw, &detail); err != nil {
		return nil, err
	}
	due, err := time.Parse(time.RFC3339Nano, detail.Grade.Due)
	if err != nil {
		return nil, err
	}
	ratedAt := utc(recordedAt)
	if detail.Grade.RatedAt != "" {
		parsed, err := time.Parse(time.RFC3339Nano, detail.Grade.RatedAt)
		if err != nil {
			return nil, err
		}
		ratedAt = parsed.UTC()
	}
	return &reviewGradeEvidence{
		Rating: detail.Grade.Rating, RatedAt: ratedAt, Due: due.UTC(), IntervalDays: detail.Grade.IntervalDays,
		Reps: detail.Grade.Reps, Fsrs: detail.Grade.Fsrs, RecordedAt: utc(recordedAt),
	}, nil
}

var _ reviewGradeAtomicStore = (*Repository)(nil)
