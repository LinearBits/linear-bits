package learning

import "context"

const publishedReadingIDsSQL = `
select i.id
from public.items i
join public.courses c
  on c.id = i.course_id and c.archived_at is null
left join public.topics t
  on t.id = i.topic_id and t.course_id = i.course_id
where i.id = any($1::text[])
  and i.kind = 'reading'
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))`

// PublishedReadingIDs returns the subset of itemIDs that are published,
// non-archived readings in a live course/topic. Used to gate lesson-read writes.
func (r *Repository) PublishedReadingIDs(
	ctx context.Context,
	itemIDs []string,
) (map[string]struct{}, error) {
	visible := make(map[string]struct{}, len(itemIDs))
	if len(itemIDs) == 0 {
		return visible, nil
	}
	rows, err := r.db.Pool().Query(ctx, publishedReadingIDsSQL, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		visible[id] = struct{}{}
	}
	return visible, rows.Err()
}

const publishedCatalogItemIDsSQL = `
select i.id
from public.items i
join public.courses c
  on c.id = i.course_id and c.archived_at is null
left join public.topics t
  on t.id = i.topic_id and t.course_id = i.course_id
left join public.problems p
  on p.id = i.problem_id
where i.id = any($1::text[])
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))
  and (i.kind <> 'problem' or (p.id is not null and p.archived_at is null))`

// PublishedCatalogItemIDs returns the subset of itemIDs that are published and
// non-archived in a live course/topic, including a live linked problem for
// problem-kind items. Used to gate coaching assignment targets.
func (r *Repository) PublishedCatalogItemIDs(
	ctx context.Context,
	itemIDs []string,
) (map[string]struct{}, error) {
	visible := make(map[string]struct{}, len(itemIDs))
	if len(itemIDs) == 0 {
		return visible, nil
	}
	rows, err := r.db.Pool().Query(ctx, publishedCatalogItemIDsSQL, itemIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		visible[id] = struct{}{}
	}
	return visible, rows.Err()
}
