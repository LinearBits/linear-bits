package interview

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// SearchHitRow is one interview session search hit returned to enterprise/search.
type SearchHitRow struct {
	Kind     string
	Category string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// SearchSessions runs full-text/trigram search over collab.interview_sessions.
func SearchSessions(
	ctx context.Context,
	q database.DBTX,
	ownerUID pgtype.UUID,
	query, likePattern string,
	limit int,
	titlesOnly bool,
) ([]SearchHitRow, error) {
	rows, err := q.Query(ctx, `
select 'interview'::text as kind,
       'jobs'::text as category,
       id::text as id,
       title,
       case when $5::bool then '' else left(coalesce(notes, ''), 120) end as subtitle,
       ('/interview/' || id::text) as url,
       greatest(case when $5::bool then 0 else ts_rank(search_vector, websearch_to_tsquery('english', $2)) end, similarity(title, $2::text) * 0.5)::float8 as score
from collab.interview_sessions
where owner_profile_id = $1
  and case when $5::bool then title ilike $3 escape '\'
           else search_vector @@ websearch_to_tsquery('english', $2) or title % $2::text end
order by 7 desc, 4 asc
limit $4`, ownerUID, query, likePattern, limit, titlesOnly)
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
