package calendly

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// SearchHitRow is one scheduled appointment search hit returned to enterprise/search.
type SearchHitRow struct {
	Kind     string
	Category string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// SearchAppointments searches a member's appointments in crm_ops.appointments.
func SearchAppointments(
	ctx context.Context,
	q database.DBTX,
	ownerUID pgtype.UUID,
	likePattern string,
	limit int,
	titlesOnly bool,
) ([]SearchHitRow, error) {
	rows, err := q.Query(ctx, `
select 'booking'::text as kind,
       'bookings'::text as category,
       id,
       coalesce(nullif(name, ''), nullif(invitee_name, ''), 'Scheduled meeting') as title,
       case when $4::bool then '' else concat_ws(' · ', nullif(invitee_email, ''), nullif(status, ''), nullif(booking_origin, '')) end as subtitle,
       '/scheduling'::text as url,
       0.56::float8 as score
from crm_ops.appointments
where not coalesce(archived, false)
  and not coalesce(voided, false)
  and (owner_profile_id = $1 or booker_profile_id = $1)
  and (not $4::bool or coalesce(nullif(name, ''), invitee_name) ilike $2 escape '\')
  and (
    name ilike $2 escape '\'
    or invitee_name ilike $2 escape '\'
    or invitee_email ilike $2 escape '\'
    or invitee_notes ilike $2 escape '\'
  )
order by 7 desc, 4 asc
limit $3`, ownerUID, likePattern, limit, titlesOnly)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SearchHitRow, 0, limit)
	for rows.Next() {
		var h SearchHitRow
		if err := rows.Scan(&h.Kind, &h.Category, &h.ID, &h.Title, &h.Subtitle, &h.URL, &h.Score); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	return out, rows.Err()
}
