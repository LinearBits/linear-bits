package clienterror

import (
	"context"
	"time"
)

// DailyCounts returns the number of client error reports received on each UTC
// day in [from, to], keyed by YYYY-MM-DD.
func (r *Repository) DailyCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	rows, err := r.db.Pool().Query(ctx, `
select to_char((e.received_at at time zone 'UTC')::date, 'YYYY-MM-DD'),
       count(*)::float8
from platform.client_error_reports e
where e.received_at >= ($1::date)::timestamp at time zone 'UTC'
  and e.received_at < ($2::date + 1)::timestamp at time zone 'UTC'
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
