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

// SearchCatalogItems searches live published items in learn.items.
func SearchCatalogItems(
	ctx context.Context,
	q database.DBTX,
	query, likePattern string,
	limit int,
	titlesOnly bool,
) ([]SearchHitRow, error) {
	rows, err := q.Query(ctx, `
select case when kind = 'lesson' then 'lesson' else 'problem' end as kind,
       'learn'::text as category,
       id,
       coalesce(nullif(title, ''), id) as title,
       case when $4::bool then '' else concat_ws(' · ', nullif(course_id, ''), nullif(difficulty, '')) end as subtitle,
       greatest(
         similarity(coalesce(title, ''), $1::text),
         case when lower(title) = lower($1::text) then 0.94 when title ilike $2 escape '\' then 0.64 else 0.40 end
       )::float8 as score
from learn.items
where archived_at is null
  and published_at is not null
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
		h.URL = StudioItemPath(h.ID)
		out = append(out, h)
	}
	return out, rows.Err()
}
