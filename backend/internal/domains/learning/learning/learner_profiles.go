package learning

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// LearnerScore holds a learner's ranked XP and derived level.
type LearnerScore struct {
	ProfileID string
	XP        int
	Level     int
}

// GlobalLearnerScores returns the top limit learners ordered by XP descending.
func (r *Repository) GlobalLearnerScores(ctx context.Context, limit int) ([]LearnerScore, error) {
	if limit <= 0 {
		limit = 50
	}
	rows, err := r.db.Pool().Query(ctx, `
select user_id::text, xp, level
from learn.learner_profiles
order by xp desc, user_id asc
limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]LearnerScore, 0)
	for rows.Next() {
		var row LearnerScore
		if err := rows.Scan(&row.ProfileID, &row.XP, &row.Level); err != nil {
			return nil, err
		}
		if row.Level < 1 {
			row.Level = 1
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// LearnerReward holds a learner's XP and derived level from learn.learner_profiles.
type LearnerReward struct {
	XP    int
	Level int
}

// RewardBalance reads the account's xp and derived level from learn.learner_profiles.
func (r *Repository) RewardBalance(ctx context.Context, q database.DBTX, id string) (int, int, error) {
	return LearnerRewardBalance(ctx, q, id)
}

// LearnerRewardBalance reads xp and derived level from learn.learner_profiles.
// Missing rows default to (0, 1, nil) because learner_profiles rows are created lazily.
func LearnerRewardBalance(ctx context.Context, q database.DBTX, id string) (int, int, error) {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return 0, 1, err
	}
	var xp, level int
	err = q.QueryRow(ctx, `
select xp, level
from learn.learner_profiles
where user_id = $1`, uid).Scan(&xp, &level)
	if database.IsNoRows(err) {
		return 0, 1, nil
	}
	return xp, level, err
}

// RewardBalancesByIDs batch-loads (xp, level) for user IDs from learn.learner_profiles.
func RewardBalancesByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]LearnerReward, error) {
	out := make(map[string]LearnerReward, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select user_id::text, xp, level
from learn.learner_profiles
where user_id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var bal LearnerReward
		if err := rows.Scan(&id, &bal.XP, &bal.Level); err != nil {
			return nil, err
		}
		out[id] = bal
	}
	return out, rows.Err()
}

// AddLearnerXPTx atomically adds delta XP (clamped at 0) to learn.learner_profiles inside tx.
func AddLearnerXPTx(ctx context.Context, tx pgx.Tx, id string, delta int) error {
	uid, err := database.ParseUUID(id)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
insert into learn.learner_profiles (user_id, xp)
values ($1, greatest(0, $2))
on conflict (user_id) do update
set xp = greatest(0, learn.learner_profiles.xp + $2),
    updated_at = now()`, uid, delta)
	return err
}

// LockLearnerForXP locks (or initializes) a learner's learn.learner_profiles row and returns current XP.
func LockLearnerForXP(ctx context.Context, tx pgx.Tx, uid pgtype.UUID) (int, error) {
	if _, err := tx.Exec(ctx, `
insert into learn.learner_profiles (user_id) values ($1)
on conflict (user_id) do nothing`, uid); err != nil {
		return 0, err
	}
	var xp int
	err := tx.QueryRow(ctx, `select xp from learn.learner_profiles where user_id = $1 for update`, uid).Scan(&xp)
	return xp, err
}

// AdjustLearnerXPTx applies delta XP on an already-locked learn.learner_profiles row and returns the new XP.
func AdjustLearnerXPTx(ctx context.Context, tx pgx.Tx, uid pgtype.UUID, delta int) (int, error) {
	var xp int
	err := tx.QueryRow(ctx, `
insert into learn.learner_profiles (user_id, xp)
values ($1, greatest(0, $2))
on conflict (user_id) do update
set xp = greatest(0, learn.learner_profiles.xp + $2),
    updated_at = now()
returning xp`, uid, delta).Scan(&xp)
	return xp, err
}
