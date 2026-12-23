package games

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// SearchHit matches enterprise/search's Hit projection without importing search.
type SearchHit struct {
	Kind     string
	Category string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// SearchGames runs FTS + trigram search against public.games.
func (r *Repository) SearchGames(ctx context.Context, query string, limit int) ([]SearchHit, error) {
	if limit <= 0 {
		return []SearchHit{}, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		select 'game'::text as kind,
		       'learn'::text as category,
		       id::text as id,
		       title,
		       'Arcade game'::text as subtitle,
		       ('/games/' || id::text) as url,
		       greatest(ts_rank(search_vector, websearch_to_tsquery('english', $1)), similarity(title, $1) * 0.5)::float8 as score
		from public.games
		where active and (search_vector @@ websearch_to_tsquery('english', $1) or title % $1)
		order by 7 desc, 4 asc
		limit $2`, query, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SearchHit, 0, limit)
	for rows.Next() {
		var h SearchHit
		if err := rows.Scan(&h.Kind, &h.Category, &h.ID, &h.Title, &h.Subtitle, &h.URL, &h.Score); err != nil {
			return nil, err
		}
		out = append(out, h)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	_ = database.IsNoRows
	return out, nil
}
