package admin

import (
	"context"
	"fmt"
)

func (h *Handler) loadContentAccess(ctx context.Context) (contentAccessSnapshot, error) {
	out := contentAccessSnapshot{Courses: []contentAccessCourse{}, Problems: []contentAccessProblem{}}
	if h.h1.Billing == nil {
		return out, errH1PortsUnavailable
	}
	if h.h2.Content == nil {
		return out, errH2PortsUnavailable
	}

	pwRows, err := h.h1.Billing.ListContentPaywalls(ctx)
	if err != nil {
		return out, fmt.Errorf("content access paywalls: %w", err)
	}
	paywalls := make(map[paywallKey]contentPaywallRow, len(pwRows))
	for _, r := range pwRows {
		paywalls[paywallKey{r.RefType, r.RefID}] = contentPaywallRow{
			entitlement: r.Entitlement, offer: r.Offer, preview: r.Preview,
		}
	}

	courseRows, err := h.h2.Content.ListContentAccessCourses(ctx)
	if err != nil {
		return out, fmt.Errorf("content access courses: %w", err)
	}
	courseIndex := map[string]int{}
	for _, r := range courseRows {
		c := contentAccessCourse{
			ID: r.ID, Title: r.Title, Family: r.Family, Group: r.Group, SortOrder: r.SortOrder, Preview: true,
		}
		if pw, ok := paywalls[paywallKey{"course", c.ID}]; ok {
			c.IsPro = pw.isPlan()
			c.Preview = pw.preview
			c.Requirement = pw.requirement()
		}
		courseIndex[c.ID] = len(out.Courses)
		out.Courses = append(out.Courses, c)
	}

	placements, err := h.h2.Content.ListContentAccessProblemPlacements(ctx)
	if err != nil {
		return out, fmt.Errorf("content access problems: %w", err)
	}
	problemIndex := map[string]int{}
	for _, r := range placements {
		idx, seen := problemIndex[r.ProblemID]
		if !seen {
			idx = len(out.Problems)
			problemIndex[r.ProblemID] = idx
			out.Problems = append(out.Problems, contentAccessProblem{
				ID: r.ProblemID, Title: r.ProblemTitle, Difficulty: r.ProblemDifficulty,
			})
		}
		out.Problems[idx].Placements = append(out.Problems[idx].Placements, contentAccessPlacement{
			ItemID: r.ItemID, CourseID: r.CourseID, CourseTitle: r.CourseTitle,
			TopicID: r.TopicID, TopicTitle: r.TopicTitle, difficulty: r.EffectiveDifficulty,
		})
	}

	out.FreeSetActive = h.freeAccess != nil && h.freeAccess.Active(ctx)
	applyContentAccessGates(out.Problems, paywalls, func(pl contentAccessPlacement) bool {
		return out.FreeSetActive &&
			(h.freeAccess.Rank(ctx, pl.ItemID) >= 0 || h.freeAccess.RuleFree(ctx, pl.CourseID, pl.difficulty))
	})

	out.Totals = contentAccessTotalsFor(out.Courses, out.Problems, courseIndex)
	return out, nil
}
