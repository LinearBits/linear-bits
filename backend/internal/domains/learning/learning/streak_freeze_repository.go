package learning

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// streakFreezeMonth is the calendar month, in the learner's time zone, that a
// freeze spent at now counts against: [from, to).
func streakFreezeMonth(now time.Time, loc *time.Location) (from, to time.Time) {
	l := now.In(loc)
	from = time.Date(l.Year(), l.Month(), 1, 0, 0, 0, 0, loc)
	return from, from.AddDate(0, 1, 0)
}

const countSpentStreakFreezesSQL = `
select count(*)::int from learn.learning_streak_freezes
where profile_id = $1 and created_at >= $2 and created_at < $3`

func (r *Repository) CountStreakFreezesSpent(ctx context.Context, profileID string, now time.Time, _ *time.Location) (int, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	// Monthly freeze quota is always anchored to UTC so callers cannot rotate ?tz=.
	from, to := streakFreezeMonth(now, time.UTC)
	var used int
	err = r.db.Pool().QueryRow(ctx, countSpentStreakFreezesSQL, pid, from, to).Scan(&used)
	return used, err
}

func (r *Repository) ListStreakFreezes(ctx context.Context, profileID string, since time.Time) ([]time.Time, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.reader().Query(ctx, `
select freeze_date
from learn.learning_streak_freezes
where profile_id = $1 and freeze_date >= $2::date
order by freeze_date desc`, pid, utcDay(since))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]time.Time, 0, 8)
	for rows.Next() {
		var d time.Time
		if err := rows.Scan(&d); err != nil {
			return nil, err
		}
		out = append(out, utcDay(d))
	}
	return out, rows.Err()
}

func (r *Repository) UseStreakFreeze(ctx context.Context, profileID string, freezeDate time.Time, source string, allowance int, now time.Time, _ *time.Location) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if r.profiles == nil {
		return errors.New("learning profile port not configured")
	}
	if _, err := r.profiles.LockProfileIDTx(ctx, tx, profileID); err != nil {
		return err
	}
	day := utcDay(freezeDate)
	var exists bool
	if err := tx.QueryRow(ctx, `select exists(select 1 from learn.learning_streak_freezes where profile_id=$1 and freeze_date=$2::date)`, pid, day).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return nil
	}
	// Monthly freeze quota is always anchored to UTC so callers cannot rotate ?tz=.
	from, to := streakFreezeMonth(now, time.UTC)
	var used int
	if err := tx.QueryRow(ctx, countSpentStreakFreezesSQL, pid, from, to).Scan(&used); err != nil {
		return err
	}
	if used >= allowance {
		return errStreakFreezeLimit
	}
	// created_at is the spend time on the same clock as the month window.
	if _, err := tx.Exec(ctx, `insert into learn.learning_streak_freezes(profile_id,freeze_date,source,created_at)
values ($1,$2::date,$3,$4) on conflict (profile_id,freeze_date) do nothing`, pid, day, source, now); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
