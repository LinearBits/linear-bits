package content

import (
	"context"
	"net/url"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func CourseMapPath(id string) string {
	return "/learn/map/" + url.PathEscape(id)
}

func StudioItemPath(id string) string {
	return "/learn/studio?item=" + url.QueryEscape(id)
}

// SearchHitRow is one course/item search hit returned to enterprise/search.
type SearchHitRow struct {
	Kind     string
	Category string
	ID       string
	Title    string
	Subtitle string
	URL      string
	Score    float64
}

// SearchCatalogCourses searches live courses in learn.courses.
func SearchCatalogCourses(
	ctx context.Context,
	q database.DBTX,
	query, likePattern string,
	limit int,
	titlesOnly bool,
) ([]SearchHitRow, error) {
	rows, err := q.Query(ctx, `
select 'course'::text as kind,
       'learn'::text as category,
       id,
       title,
       case when $4::bool then '' else left(coalesce(summary, ''), 120) end as subtitle,
       greatest(
         similarity(title, $1::text),
         case when lower(title) = lower($1::text) then 0.95 when title ilike $2 escape '\' then 0.68 else 0.45 end
       )::float8 as score
from learn.courses
where archived_at is null
  and (title ilike $2 escape '\' or summary ilike $2 escape '\')
order by score desc, title asc
limit $3`, query, likePattern, limit, titlesOnly)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SearchHitRow, 0, limit)
	for rows.Next() {
		var h SearchHitRow
		if err := rows.Scan(&h.Kind, &h.Category, &h.ID, &h.Title, &h.Subtitle, &h.Score); err != nil {
			return nil, err
		}
		h.URL = CourseMapPath(h.ID)
		out = append(out, h)
	}
	return out, rows.Err()
}

// SearchCatalogItems searches live published items in learn.items using hybrid
// PG18 tsvector full-text + trigram/ILIKE ranking fused with Reciprocal Rank Fusion (RRF).
func SearchCatalogItems(
	ctx context.Context,
	q database.DBTX,
	query, likePattern string,
	limit int,
	titlesOnly bool,
) ([]SearchHitRow, error) {
	rows, err := q.Query(ctx, `
with fts as (
  select id,
         row_number() over (order by ts_rank_cd(search_vector, websearch_to_tsquery('english', $1::text)) desc, title asc) as rank
  from learn.items
  where archived_at is null
    and published_at is not null
    and $1::text <> ''
    and search_vector @@ websearch_to_tsquery('english', $1::text)
  limit $3 * 3
),
trgm as (
  select id,
         greatest(
           similarity(coalesce(title, ''), $1::text),
           case when lower(title) = lower($1::text) then 0.94 when title ilike $2 escape '\' then 0.64 else 0.40 end
         )::float8 as trgm_score,
         row_number() over (
           order by greatest(
             similarity(coalesce(title, ''), $1::text),
             case when lower(title) = lower($1::text) then 0.94 when title ilike $2 escape '\' then 0.64 else 0.40 end
           ) desc, title asc
         ) as rank
  from learn.items
  where archived_at is null
    and published_at is not null
    and (title ilike $2 escape '\' or summary ilike $2 escape '\')
  limit $3 * 3
),
fused as (
  select coalesce(fts.id, trgm.id) as id,
         (coalesce(1.0 / (60.0 + fts.rank), 0.0) + coalesce(1.0 / (60.0 + trgm.rank), 0.0))::float8 as rrf_score,
         coalesce(trgm.trgm_score, 0.0)::float8 as trgm_score
  from fts
  full outer join trgm on trgm.id = fts.id
)
select case when i.kind = 'lesson' then 'lesson' else 'problem' end as kind,
       'learn'::text as category,
       i.id,
       coalesce(nullif(i.title, ''), i.id) as title,
       case when $4::bool then '' else concat_ws(' · ', nullif(i.course_id, ''), nullif(i.difficulty, '')) end as subtitle,
       greatest(fused.trgm_score, (fused.rrf_score * 30.0))::float8 as score
from fused
join learn.items i on i.id = fused.id
order by fused.rrf_score desc, fused.trgm_score desc, i.title asc
limit $3`, query, likePattern, limit, titlesOnly)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SearchHitRow, 0, limit)
	for rows.Next() {
		var h SearchHitRow
		if err := rows.Scan(&h.Kind, &h.Category, &h.ID, &h.Title, &h.Subtitle, &h.Score); err != nil {
			return nil, err
		}
		h.URL = StudioItemPath(h.ID)
		out = append(out, h)
	}
	return out, rows.Err()
}
