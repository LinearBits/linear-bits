package content

import "context"

// AdminCourseSources counts each course's live topics and published items.
func (r *Repository) AdminCourseSources(ctx context.Context) (*AdminCourseSources, error) {
	out := &AdminCourseSources{Courses: []AdminCourseSource{}}
	if err := r.db.Pool().QueryRow(ctx,
		`select coalesce((select digest from public.extension_catalog_state), '')`,
	).Scan(&out.CatalogDigest); err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		select c.id, coalesce(nullif(c.title, ''), c.id), c.extension_pack_id, c.archived_at is not null,
			(select count(*) from public.topics t where t.course_id = c.id and t.archived_at is null),
			n.lessons, n.problems, n.checkpoints
		from public.courses c
		cross join lateral (
			select count(*) filter (where i.kind = 'reading') as lessons,
				count(*) filter (where i.kind = 'problem') as problems,
				count(*) filter (where i.kind = 'quiz') as checkpoints
			from public.items i
			where i.course_id = c.id and i.archived_at is null and i.published_at is not null
		) n
		order by c.sort_order, c.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var course AdminCourseSource
		if err := rows.Scan(&course.ID, &course.Title, &course.PackID, &course.Archived,
			&course.Topics, &course.Lessons, &course.Problems, &course.Checkpoints); err != nil {
			return nil, err
		}
		out.Courses = append(out.Courses, course)
	}
	return out, rows.Err()
}
