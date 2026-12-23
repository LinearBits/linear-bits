package learning

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AwardDayXP awards every (day, source) pair in one transaction and one bulk
// CTE so a mid-loop failure cannot leave partial daily XP and multi-source days
// execute in a single database round-trip.
func (r *Repository) AwardDayXP(
	ctx context.Context,
	ownerID string,
	day time.Time,
	sources map[string]int,
) (int, error) {
	if len(sources) == 0 {
		return 0, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return 0, err
	}
	keys := make([]string, 0, len(sources))
	amounts := make([]int32, 0, len(sources))
	for source, amount := range sources {
		if amount <= 0 {
			continue
		}
		if amount > maxLearningXPAward {
			return 0, errLearningXPAwardTooLarge
		}
		keys = append(keys, source)
		amounts = append(amounts, int32(amount))
	}
	if len(keys) == 0 {
		return 0, nil
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if err := r.lockRewardProfile(ctx, tx, ownerID); err != nil {
		return 0, err
	}
	var total int32
	if err := tx.QueryRow(ctx, `
with claimed as (
  insert into public.learning_xp_events (profile_id, earned_on, source, amount)
  select $1, $2, s.source, s.amount
  from unnest($3::text[], $4::int[]) as s(source, amount)
  on conflict (profile_id, earned_on, source) do nothing
  returning amount
)
select coalesce((select sum(amount)::int from claimed), 0)`,
		uid, pgDate(utcDay(day)), keys, amounts,
	).Scan(&total); err != nil {
		return 0, err
	}
	if total > 0 {
		if r.profiles == nil {
			return 0, errors.New("learning profile port not configured")
		}
		if err := r.profiles.AddProfileXPTx(ctx, tx, ownerID, int(total)); err != nil {
			return 0, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return int(total), nil
}
