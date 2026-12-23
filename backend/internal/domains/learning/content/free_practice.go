package content

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// FreePracticePublishedCatalog returns how many of itemIDs resolve to
// published, non-archived problems and the sorted distinct course IDs covering
// them.
func FreePracticePublishedCatalog(ctx context.Context, pool *pgxpool.Pool, itemIDs []string) (publishedCount int, courseIDs []string, err error) {
	if len(itemIDs) == 0 {
		return 0, []string{}, nil
	}
	if err = pool.QueryRow(ctx, `
select count(*)::int,
       coalesce(array_agg(distinct i.course_id order by i.course_id), '{}'::text[])
from public.items i
join public.problems p
  on p.id = i.problem_id
 and p.archived_at is null
join public.courses c
  on c.id = i.course_id
 and c.archived_at is null
left join public.topics t
  on t.id = i.topic_id
where i.id = any($1::text[])
  and i.kind = 'problem'
  and i.published_at is not null
  and i.archived_at is null
  and (i.topic_id is null or (t.id is not null and t.archived_at is null))`, itemIDs).Scan(&publishedCount, &courseIDs); err != nil {
		return 0, nil, fmt.Errorf("inspect free-practice published catalog: %w", err)
	}
	return publishedCount, courseIDs, nil
}
