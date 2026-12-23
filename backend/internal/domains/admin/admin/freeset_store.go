package admin

import "context"

// Match the public problem preview: a live item also needs a live problem,
// course, and (when assigned) topic. Counting only the item row made the admin
// report say a retired problem was still available to learners.
const resolvedFreeSetCountSQL = `
select count(*)::int
from public.items i
join public.problems p on p.id = i.problem_id and p.archived_at is null
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id
  and t.course_id = i.course_id and t.archived_at is null
where i.id = any($1::text[])
  and i.kind = 'problem'
  and i.archived_at is null
  and i.published_at is not null
  and (i.topic_id is null or t.id is not null)`

// resolvedFreeSetCount counts curated ids learners can still open.
func (h *Handler) resolvedFreeSetCount(ctx context.Context, ids []string) (int, error) {
	var n int
	err := h.db.Pool().QueryRow(ctx, resolvedFreeSetCountSQL, ids).Scan(&n)
	if err != nil {
		return 0, err
	}
	return n, nil
}
