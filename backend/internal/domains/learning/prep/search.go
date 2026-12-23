package prep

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

// SearchPrepPlans runs owner-scoped FTS + trigram search against public.prep_plans.
func (r *Repository) SearchPrepPlans(ctx context.Context, ownerID, query, likePattern string, limit int, titlesOnly bool) ([]SearchHit, error) {
	if limit <= 0 {
		return []SearchHit{}, nil
	}
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		select 'plan'::text as kind,
		       'learn'::text as category,
		       id::text as id,
		       title,
		       left(coalesce(notes, ''), 120) as subtitle,
		       ('/prep-plans/' || id::text) as url,
		       greatest(
		         case when $5::boolean then 0 else ts_rank(search_vector, websearch_to_tsquery('english', $2)) end,
		         similarity(title, $2) * 0.5
		       )::float8 as score
		from public.prep_plans
		where owner_profile_id = $1
		  and case when $5::boolean then title ilike $3 escape '\'
		           else search_vector @@ websearch_to_tsquery('english', $2) or title % $2 end
		order by 7 desc, 4 asc
		limit $4`, uid, query, likePattern, limit, titlesOnly)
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
	return out, rows.Err()
}

// PlanTemplateVisible reports whether plan template id is published and active.
func (r *Repository) PlanTemplateVisible(ctx context.Context, id string) (bool, error) {
	var visible bool
	err := r.db.Pool().QueryRow(ctx, `
		select exists (
		  select 1 from public.plan_templates
		  where id = $1 and published_at is not null and archived_at is null
		)`, id).Scan(&visible)
	return visible, err
}

// CanonicalFreePracticeItemIDsIfPublished returns the item IDs of the canonical
// free-practice template only when it is marked free-set, published, and active.
func (r *Repository) CanonicalFreePracticeItemIDsIfPublished(ctx context.Context) ([]string, error) {
	rows, err := r.db.Pool().Query(ctx, `
		select pti.item_id
		from public.plan_template_items pti
		join public.plan_templates pt
		  on pt.id = pti.template_id
		 and pt.id = 'free-practice'
		 and pt.is_free_set
		 and pt.published_at is not null
		 and pt.archived_at is null
		order by pti.position asc, pti.item_id asc`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}
