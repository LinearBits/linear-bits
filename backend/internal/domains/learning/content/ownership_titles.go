package content

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// CatalogCourseSummary describes a live course for cross-domain training imports.
type CatalogCourseSummary struct {
	ID             string
	Title          string
	Summary        string
	TopicCount     int
	ItemCount      int
	EstimatedHours float64
}

// CourseTitlesByIDs returns titles of non-archived courses keyed by course ID.
func (r *Repository) CourseTitlesByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	out := make(map[string]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.db.Pool().Query(ctx,
		`select id, title from public.courses where id = any($1::text[]) and archived_at is null`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, title string
		if err := rows.Scan(&id, &title); err != nil {
			return nil, err
		}
		out[id] = title
	}
	return out, rows.Err()
}

// LearnCatalogCourses describes the requested live courses for ERP training imports.
// Unknown and archived courses are omitted.
func (r *Repository) LearnCatalogCourses(ctx context.Context, courseIDs []string) ([]CatalogCourseSummary, error) {
	if len(courseIDs) == 0 {
		return nil, nil
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT c.id, c.title, COALESCE(c.summary, ''),
		       (SELECT count(*) FROM public.topics t WHERE t.course_id = c.id AND t.archived_at IS NULL),
		       COALESCE(items.n, 0), COALESCE(items.minutes, 0)
		  FROM public.courses c
		  LEFT JOIN LATERAL (
		    SELECT count(*) AS n, sum(COALESCE(NULLIF(i.estimated_minutes, 0), 20)) AS minutes
		      FROM public.items i
		      JOIN public.topics t ON t.id = i.topic_id AND t.archived_at IS NULL
		     WHERE t.course_id = c.id AND i.archived_at IS NULL
		  ) items ON true
		 WHERE c.id = ANY($1::text[]) AND c.archived_at IS NULL`, courseIDs)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (CatalogCourseSummary, error) {
		var c CatalogCourseSummary
		var topics, items, minutes int64
		if err := row.Scan(&c.ID, &c.Title, &c.Summary, &topics, &items, &minutes); err != nil {
			return c, err
		}
		c.TopicCount, c.ItemCount = int(topics), int(items)
		hours := float64(minutes) / 60
		c.EstimatedHours = max(1, float64(int(hours*2+0.5))/2)
		return c, nil
	})
}
