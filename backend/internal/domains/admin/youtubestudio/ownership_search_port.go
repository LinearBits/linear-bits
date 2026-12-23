package youtubestudio

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// SearchHitRow is one published article search hit returned to enterprise/search.
type SearchHitRow struct {
	Kind     string
	Category string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// SearchPublishedArticles searches public studio_article rows in crm_ops.documents.
func SearchPublishedArticles(
	ctx context.Context,
	q database.DBTX,
	query, likePattern string,
	limit int,
	titlesOnly bool,
) ([]SearchHitRow, error) {
	rows, err := q.Query(ctx, `
select 'article'::text as kind,
       'knowledge'::text as category,
       slug as id,
       coalesce(nullif(title, ''), slug) as title,
       case when $4::bool then '' else left(coalesce(nullif(summary, ''), nullif(subtitle, ''), doc_kind), 120) end as subtitle,
       ('/articles/' || slug) as url,
       greatest(
         similarity(coalesce(title, ''), $1::text),
         case when title ilike $2 escape '\' then 0.66 else 0.44 end
       )::float8 as score
from crm_ops.documents
where tenant_id = kernel.system_tenant_id()
  and doc_kind = 'studio_article'
  and is_public
  and not coalesce(archived, false)
  and deleted_at is null
  and status = 'published'
  and nullif(slug, '') is not null
  and (
    title ilike $2 escape '\'
    or summary ilike $2 escape '\'
    or subtitle ilike $2 escape '\'
  )
order by 7 desc, 4 asc
limit $3`, query, likePattern, limit, titlesOnly)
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
