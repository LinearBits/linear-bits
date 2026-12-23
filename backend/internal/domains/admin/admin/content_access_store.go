package admin

import (
	"context"
	"fmt"
	"strings"
)

func (h *Handler) loadContentAccess(ctx context.Context) (contentAccessSnapshot, error) {
	pool := h.db.Pool()
	out := contentAccessSnapshot{Courses: []contentAccessCourse{}, Problems: []contentAccessProblem{}}

	paywalls := map[paywallKey]contentPaywallRow{}
	rows, err := pool.Query(ctx, `
select ref_type, ref_id, coalesce(required_entitlement, ''), coalesce(required_offer_id, ''), preview
from billing.paywalls
where ref_type in ('course', 'topic', 'item', 'problem')`)
	if err != nil {
		return out, fmt.Errorf("content access paywalls: %w", err)
	}
	for rows.Next() {
		var key paywallKey
		var row contentPaywallRow
		if err := rows.Scan(&key.refType, &key.refID, &row.entitlement, &row.offer, &row.preview); err != nil {
			rows.Close()
			return out, fmt.Errorf("content access paywalls: %w", err)
		}
		row.entitlement = strings.TrimSpace(row.entitlement)
		row.offer = strings.TrimSpace(row.offer)
		paywalls[key] = row
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return out, fmt.Errorf("content access paywalls: %w", err)
	}

	courseIndex := map[string]int{}
	rows, err = pool.Query(ctx, `
select c.id, coalesce(nullif(btrim(c.title), ''), c.id), coalesce(c.family, ''),
  coalesce(c."group", ''), c.sort_order
from public.courses c
where c.archived_at is null
order by c.sort_order, c.title, c.id`)
	if err != nil {
		return out, fmt.Errorf("content access courses: %w", err)
	}
	for rows.Next() {
		var c contentAccessCourse
		if err := rows.Scan(&c.ID, &c.Title, &c.Family, &c.Group, &c.SortOrder); err != nil {
			rows.Close()
			return out, fmt.Errorf("content access courses: %w", err)
		}
		c.Preview = true
		if pw, ok := paywalls[paywallKey{"course", c.ID}]; ok {
			c.IsPro = pw.isPlan()
			c.Preview = pw.preview
			c.Requirement = pw.requirement()
		}
		courseIndex[c.ID] = len(out.Courses)
		out.Courses = append(out.Courses, c)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return out, fmt.Errorf("content access courses: %w", err)
	}

	// Placements in catalog order, so problems come out in the order a learner
	// meets them. Dead placements (archived item, course, or assigned topic)
	// are not reachable and do not count.
	problemIndex := map[string]int{}
	rows, err = pool.Query(ctx, `
select p.id, coalesce(nullif(btrim(p.title), ''), p.id), coalesce(p.difficulty, ''),
  i.id, c.id, coalesce(nullif(btrim(c.title), ''), c.id),
  coalesce(t.id, ''), coalesce(t.title, ''),
  coalesce(nullif(btrim(i.difficulty), ''), p.difficulty, '')
from public.problems p
join public.items i on i.problem_id = p.id and i.kind = 'problem' and i.archived_at is null
  and i.published_at is not null
join public.courses c on c.id = i.course_id and c.archived_at is null
left join public.topics t on t.id = i.topic_id and t.course_id = i.course_id and t.archived_at is null
where p.archived_at is null
  and (i.topic_id is null or t.id is not null)
order by c.sort_order, c.title, c.id, t.sort_order nulls first, i.sort_order, i.id`)
	if err != nil {
		return out, fmt.Errorf("content access problems: %w", err)
	}
	for rows.Next() {
		var id, title, difficulty string
		var pl contentAccessPlacement
		if err := rows.Scan(&id, &title, &difficulty, &pl.ItemID, &pl.CourseID, &pl.CourseTitle,
			&pl.TopicID, &pl.TopicTitle, &pl.difficulty); err != nil {
			rows.Close()
			return out, fmt.Errorf("content access problems: %w", err)
		}
		idx, seen := problemIndex[id]
		if !seen {
			idx = len(out.Problems)
			problemIndex[id] = idx
			out.Problems = append(out.Problems, contentAccessProblem{ID: id, Title: title, Difficulty: difficulty})
		}
		out.Problems[idx].Placements = append(out.Problems[idx].Placements, pl)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return out, fmt.Errorf("content access problems: %w", err)
	}

	out.FreeSetActive = h.freeAccess != nil && h.freeAccess.Active(ctx)
	applyContentAccessGates(out.Problems, paywalls, func(pl contentAccessPlacement) bool {
		return out.FreeSetActive &&
			(h.freeAccess.Rank(ctx, pl.ItemID) >= 0 || h.freeAccess.RuleFree(ctx, pl.CourseID, pl.difficulty))
	})

	out.Totals = contentAccessTotalsFor(out.Courses, out.Problems, courseIndex)
	return out, nil
}
