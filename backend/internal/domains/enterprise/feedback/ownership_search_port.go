package feedback

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// SearchHitRow is one product feedback ticket search hit returned to enterprise/search.
type SearchHitRow struct {
	Kind     string
	Category string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// SearchTickets searches a reporter's product_feedback tickets in crm_ops.tickets.
func SearchTickets(
	ctx context.Context,
	q database.DBTX,
	ownerUID pgtype.UUID,
	likePattern string,
	limit int,
	titlesOnly bool,
) ([]SearchHitRow, error) {
	rows, err := q.Query(ctx, `
select 'ticket'::text as kind,
       'support'::text as category,
       id,
       coalesce(nullif(subject, ''), coalesce(reference, 'Support ticket')) as title,
       case when $4::bool then '' else concat_ws(' · ', nullif(reference, ''), nullif(status, ''), nullif(kind, '')) end as subtitle,
       '/feedback'::text as url,
       case when reference ilike $2 escape '\' then 0.88 else 0.58 end::float8 as score
from crm_ops.tickets
where not coalesce(archived, false)
  and not coalesce(voided, false)
  and ticket_origin = 'product_feedback'
  and reporter_profile_id = $1
  and (not $4::bool or coalesce(nullif(subject, ''), reference) ilike $2 escape '\')
  and (
    subject ilike $2 escape '\'
    or description ilike $2 escape '\'
    or reference ilike $2 escape '\'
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
