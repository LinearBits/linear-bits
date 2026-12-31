package learning

import (
	"context"
	"crypto/sha256"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Checkpoint grading cooldown. The grader answers pass/fail only, so an
// attempt reveals one bit; the cooldown bounds how fast those bits come. It
// lives in Postgres so every replica shares it (a per-replica map multiplied
// the budget by the replica count), and it backs off after repeated failures.
const (
	checkpointGradeFreeFailures = 2
	checkpointGradeMaxCooldown  = 15 * time.Minute
	checkpointGradeMaxFailures  = 20
)

// checkpointGradeCooldown is the wait after an attempt that leaves failures
// consecutive failed attempts: the base cooldown for the first few, then
// doubling, capped at checkpointGradeMaxCooldown.
func checkpointGradeCooldown(base time.Duration, failures int) time.Duration {
	if base <= 0 {
		return 0
	}
	wait := base
	for i := checkpointGradeFreeFailures; i < failures && wait < checkpointGradeMaxCooldown; i++ {
		wait *= 2
	}
	return min(wait, checkpointGradeMaxCooldown)
}

// checkpointGradeThrottleStore is the shared cooldown. ClaimCheckpointGrade
// takes the next attempt slot for key or reports how long until it opens;
// RecordCheckpointGrade sets the next slot from the attempt's outcome.
type checkpointGradeThrottleStore interface {
	ClaimCheckpointGrade(ctx context.Context, key string, now time.Time, base time.Duration) (bool, time.Duration, error)
	RecordCheckpointGrade(ctx context.Context, key string, passed bool, now time.Time, base time.Duration) error
}

func checkpointGradeKeyHash(key string) []byte {
	sum := sha256.Sum256([]byte(key))
	return sum[:]
}

// claimCheckpointGradeSQL takes the attempt slot in one statement: the
// conflict row lock serialises concurrent claims, and the update applies only
// when the slot has opened. The interval mirrors checkpointGradeCooldown.
const claimCheckpointGradeSQL = `
insert into learn.learning_checkpoint_grade_throttle (key_hash, failures, next_allowed_at, updated_at)
values ($1, 0, $2::timestamptz + make_interval(secs => $3::float8), now())
on conflict (key_hash) do update
set next_allowed_at = $2::timestamptz + least(
      make_interval(secs => $3::float8 * power(2, greatest(learn.learning_checkpoint_grade_throttle.failures - $4::int, 0))),
      make_interval(secs => $5::float8)),
    updated_at = now()
where learn.learning_checkpoint_grade_throttle.next_allowed_at <= $2::timestamptz
returning true`

// ClaimCheckpointGrade opens an attempt when the key's cooldown has lapsed,
// pushing the next slot out by the cooldown for its current failure count so
// a concurrent attempt on another replica is refused.
func (r *Repository) ClaimCheckpointGrade(
	ctx context.Context, key string, now time.Time, base time.Duration,
) (bool, time.Duration, error) {
	hash := checkpointGradeKeyHash(key)
	var claimed bool
	err := r.db.Pool().QueryRow(ctx, claimCheckpointGradeSQL, hash, now, base.Seconds(),
		checkpointGradeFreeFailures, checkpointGradeMaxCooldown.Seconds()).Scan(&claimed)
	if err == nil {
		return true, 0, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return false, 0, err
	}
	var nextAllowed pgtype.Timestamptz
	if err := r.db.Pool().QueryRow(ctx, `
select next_allowed_at from learn.learning_checkpoint_grade_throttle where key_hash = $1`, hash,
	).Scan(&nextAllowed); err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return false, 0, err
	}
	wait := base
	if nextAllowed.Valid && nextAllowed.Time.After(now) {
		wait = nextAllowed.Time.Sub(now)
	}
	return false, wait, nil
}

const recordCheckpointGradeSQL = `
insert into learn.learning_checkpoint_grade_throttle (key_hash, failures, next_allowed_at, updated_at)
values (
  $1,
  case when $7::boolean then 0 else 1 end,
  $2::timestamptz + least(
    make_interval(secs => greatest($3::float8, 0) * power(2, least(greatest((case when $7::boolean then 0 else 1 end) - $4::int, 0), 30))),
    make_interval(secs => $5::float8)),
  now()
)
on conflict (key_hash) do update
set failures = case
      when $7::boolean then 0
      else least(learn.learning_checkpoint_grade_throttle.failures + 1, $6::int)
    end,
    next_allowed_at = $2::timestamptz + least(
      make_interval(secs => greatest($3::float8, 0) * power(2, least(greatest((case
        when $7::boolean then 0
        else least(learn.learning_checkpoint_grade_throttle.failures + 1, $6::int)
      end) - $4::int, 0), 30))),
      make_interval(secs => $5::float8)),
    updated_at = now()`

// RecordCheckpointGrade resets the failure run on a pass and extends it on a
// fail atomically in SQL, and drops rows that lapsed more than a day ago.
func (r *Repository) RecordCheckpointGrade(
	ctx context.Context, key string, passed bool, now time.Time, base time.Duration,
) error {
	hash := checkpointGradeKeyHash(key)
	if _, err := r.db.Pool().Exec(ctx, recordCheckpointGradeSQL,
		hash, now, base.Seconds(), checkpointGradeFreeFailures,
		checkpointGradeMaxCooldown.Seconds(), checkpointGradeMaxFailures, passed); err != nil {
		return err
	}
	_, err := r.db.Pool().Exec(ctx, `
delete from learn.learning_checkpoint_grade_throttle
where key_hash in (
  select key_hash from learn.learning_checkpoint_grade_throttle
  where next_allowed_at < $1
  limit 100
)`, now.Add(-24*time.Hour))
	return err
}

var _ checkpointGradeThrottleStore = (*Repository)(nil)

// RecordCheckpointPassVersion stamps the checkpoint version a graded pass was
// made at (assessment_results.passed_content_version).
func (r *Repository) RecordCheckpointPassVersion(ctx context.Context, ownerID, checkpointID, version string) error {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
update learn.assessment_results
set passed_content_version = left($3, 80)
where profile_id = $1 and checkpoint_id = $2 and passed_at is not null
  and passed_content_version is distinct from left($3, 80)`, uid, checkpointID, version)
	return err
}

var _ checkpointPassVersionStore = (*Repository)(nil)
