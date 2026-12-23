package feedback

import (
	"context"
	"time"
)

// DailyProductFeedbackCounts returns the number of product_feedback tickets
// created on each UTC day in [from, to], keyed by YYYY-MM-DD.
func (r *Repository) DailyProductFeedbackCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	rows, err := r.db.Pool().Query(ctx, `
select to_char((f.created_at at time zone 'UTC')::date, 'YYYY-MM-DD'),
       count(*)::float8
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback'
  and f.created_at >= ($1::date)::timestamp at time zone 'UTC'
  and f.created_at < ($2::date + 1)::timestamp at time zone 'UTC'
group by 1`,
		from.UTC().Format(time.DateOnly), to.UTC().Format(time.DateOnly))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]float64)
	for rows.Next() {
		var day string
		var n float64
		if err := rows.Scan(&day, &n); err != nil {
			return nil, err
		}
		out[day] = n
	}
	return out, rows.Err()
}

// ProductFeedbackCountsByProfiles returns non-internal product_feedback ticket
// counts per reporter profile in [since, asOf).
func (r *Repository) ProductFeedbackCountsByProfiles(
	ctx context.Context, profileIDs []string, since, asOf time.Time,
) (map[string]int, error) {
	out := make(map[string]int, len(profileIDs))
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
select f.reporter_profile_id::text, count(*)::int
from crm_ops.tickets f
where f.ticket_origin = 'product_feedback'
  and f.reporter_profile_id = any($1::uuid[])
  and not f.is_internal
  and f.created_at >= $2
  and f.created_at < $3
group by f.reporter_profile_id`,
		profileIDs, since.UTC(), asOf.UTC())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var count int
		if err := rows.Scan(&id, &count); err != nil {
			return nil, err
		}
		out[id] = count
	}
	return out, rows.Err()
}
