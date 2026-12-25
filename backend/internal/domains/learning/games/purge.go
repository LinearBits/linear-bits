package games

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeDailyChallengeAttempts removes up to limit daily-challenge attempt
// tickets created before cutoff. Scores live in daily_challenge_scores.
func PurgeDailyChallengeAttempts(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	pool := db.Pool()
	if pool == nil {
		return 0, errors.New("database pool unavailable")
	}
	tag, err := pool.Exec(ctx, `
delete from public.daily_challenge_attempts
where ctid in (
  select ctid from public.daily_challenge_attempts
  where created_at < $1
  limit $2
)`, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
