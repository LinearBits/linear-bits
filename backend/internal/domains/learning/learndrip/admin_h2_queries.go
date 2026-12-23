package learndrip

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// AdminLifecycleMailRow summarizes one sent lifecycle email for admin inspection.
type AdminLifecycleMailRow struct {
	Kind   string
	SentAt time.Time
}

// LifecycleMailCounts7d aggregates lifecycle mail sends over the last 7 days.
func LifecycleMailCounts7d(ctx context.Context, pool *pgxpool.Pool) (map[string]int64, error) {
	out := map[string]int64{}
	var exists bool
	if err := pool.QueryRow(ctx, `select to_regclass('public.learning_lifecycle_mail') is not null`).Scan(&exists); err != nil {
		return nil, err
	}
	if !exists {
		return out, nil
	}
	rows, err := pool.Query(ctx, `select kind, count(*) from public.learning_lifecycle_mail
  where sent_at >= now() - interval '7 days' group by kind`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var k string
		var n int64
		if err := rows.Scan(&k, &n); err != nil {
			return nil, err
		}
		out[k] = n
	}
	return out, rows.Err()
}

// GetAdminDripPreferenceForProfile reads a learner's drip opt-out state if the table exists.
func GetAdminDripPreferenceForProfile(
	ctx context.Context,
	pool *pgxpool.Pool,
	uid pgtype.UUID,
) (optedOutAt *time.Time, createdAt time.Time, found, available bool, err error) {
	if err = pool.QueryRow(ctx, `select to_regclass('public.learning_drip_preferences') is not null`).Scan(&available); err != nil {
		return nil, time.Time{}, false, false, err
	}
	if !available {
		return nil, time.Time{}, false, false, nil
	}
	err = pool.QueryRow(ctx, `
select opted_out_at, created_at from public.learning_drip_preferences where profile_id = $1`, uid).
		Scan(&optedOutAt, &createdAt)
	if database.IsNoRows(err) {
		return nil, time.Time{}, false, true, nil
	}
	if err != nil {
		return nil, time.Time{}, false, true, err
	}
	return optedOutAt, createdAt, true, true, nil
}

// ListRecentLifecycleMailForProfile returns recent lifecycle mail rows if the table exists.
func ListRecentLifecycleMailForProfile(
	ctx context.Context,
	pool *pgxpool.Pool,
	uid pgtype.UUID,
	limit int,
) ([]AdminLifecycleMailRow, bool, error) {
	var available bool
	if err := pool.QueryRow(ctx, `select to_regclass('public.learning_lifecycle_mail') is not null`).Scan(&available); err != nil {
		return nil, false, err
	}
	if !available {
		return nil, false, nil
	}
	rows, err := pool.Query(ctx, `
select kind, sent_at from public.learning_lifecycle_mail
where profile_id = $1 order by sent_at desc limit $2`, uid, limit)
	if err != nil {
		return nil, true, err
	}
	defer rows.Close()
	items := []AdminLifecycleMailRow{}
	for rows.Next() {
		var r AdminLifecycleMailRow
		if err := rows.Scan(&r.Kind, &r.SentAt); err != nil {
			return nil, true, err
		}
		items = append(items, r)
	}
	return items, true, rows.Err()
}
