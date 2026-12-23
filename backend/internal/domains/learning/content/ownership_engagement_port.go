package content

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ProblemIDsByTag returns every problem_id tagged with tagID.
func ProblemIDsByTag(ctx context.Context, q database.DBTX, tagID string) ([]string, error) {
	if tagID == "" {
		return []string{}, nil
	}
	rows, err := q.Query(ctx, `select problem_id from public.problem_tags where tag_id = $1`, tagID)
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

// ProblemTagsForProblems returns tag_ids (restricted to tagFilter) grouped by problem_id.
func ProblemTagsForProblems(
	ctx context.Context,
	q database.DBTX,
	problemIDs, tagFilter []string,
) (map[string][]string, error) {
	out := map[string][]string{}
	if len(problemIDs) == 0 || len(tagFilter) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select pt.problem_id, pt.tag_id
from public.problem_tags pt
where pt.problem_id = any($1::text[])
  and pt.tag_id = any($2::text[])`, problemIDs, tagFilter)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var problemID, tagID string
		if err := rows.Scan(&problemID, &tagID); err != nil {
			return nil, err
		}
		out[problemID] = append(out[problemID], tagID)
	}
	return out, rows.Err()
}

// PublishedMemoryRoomIDs returns distinct published, non-archived memory room
// item IDs matching the optional problemID and tagID filters.
func PublishedMemoryRoomIDs(
	ctx context.Context,
	q database.DBTX,
	problemID, tagID string,
) ([]string, error) {
	rows, err := q.Query(ctx, `
select distinct s.item_id
from public.memory_room_specs s
join public.items i on i.id = s.item_id and i.published_at is not null and i.archived_at is null
where ($1 = '' or s.item_id = $1)
  and ($2 = '' or exists (
    select 1 from public.problem_tags pt where pt.problem_id = s.item_id and pt.tag_id = $2
  ))`, problemID, tagID)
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
