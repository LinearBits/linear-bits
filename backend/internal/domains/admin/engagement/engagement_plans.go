package engagement

import (
	"context"
	"fmt"
	"sort"
	"time"
)

func (h *Handler) queryEngagementPlans(ctx context.Context, w engagementWindow, out *engagementReport) error {
	if err := h.requirePort("prep", h.ports.Prep != nil); err != nil {
		return err
	}
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return err
	}
	testIDs, testSet, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return fmt.Errorf("learning plans test profiles: %w", err)
	}
	templates, err := h.ports.Prep.ListPublishedTemplates(ctx)
	if err != nil {
		return fmt.Errorf("learning plans templates: %w", err)
	}
	rawPlans, err := h.ports.Prep.ListPrepPlans(ctx, w.To, w.PlanID)
	if err != nil {
		return fmt.Errorf("learning plans: %w", err)
	}
	ownerSet := map[string]bool{}
	for _, p := range rawPlans {
		ownerSet[p.OwnerProfileID] = true
	}
	meta, err := h.loadProfileMetaMap(ctx, ownerSet)
	if err != nil {
		return fmt.Errorf("learning plans profiles: %w", err)
	}
	trackedPlans := make([]PrepPlanRow, 0, len(rawPlans))
	planByID := map[string]PrepPlanRow{}
	hasPlanForTemplate := map[string]bool{}
	for _, p := range rawPlans {
		m, ok := meta[p.OwnerProfileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		trackedPlans = append(trackedPlans, p)
		planByID[p.ID] = p
		hasPlanForTemplate[p.SourceTemplateID] = true
	}

	type evStats struct {
		detailViews, runStarts, runFinishes int
		completions                         map[string]bool
	}
	evByTemplate := map[string]*evStats{}
	retByTemplate := map[string]map[string]map[string]bool{}
	planIDs := make([]string, 0, len(trackedPlans))
	for _, p := range trackedPlans {
		planIDs = append(planIDs, p.ID)
	}
	if len(planIDs) > 0 {
		rows, err := h.db.Pool().Query(ctx, `
select e.plan_id, e.profile_id::text, e.session_id::text, e.name, e.problem_id
from platform.product_engagement_events e
where e.plan_id = any($3::text[])
  and e.created_at >= $1 and e.created_at < $2
  and e.name in ('plan_viewed','plan_run_started','plan_run_finished','plan_item_completed')`,
			w.From, w.To, planIDs)
		if err != nil {
			return fmt.Errorf("learning plans events: %w", err)
		}
		for rows.Next() {
			var planID, profileID, sessionID, name, problemID string
			if err = rows.Scan(&planID, &profileID, &sessionID, &name, &problemID); err != nil {
				break
			}
			p, ok := planByID[planID]
			if !ok {
				continue
			}
			tid := p.SourceTemplateID
			st := evByTemplate[tid]
			if st == nil {
				st = &evStats{completions: map[string]bool{}}
				evByTemplate[tid] = st
			}
			switch name {
			case "plan_viewed":
				st.detailViews++
			case "plan_run_started":
				st.runStarts++
				if retByTemplate[tid] == nil {
					retByTemplate[tid] = map[string]map[string]bool{}
				}
				if retByTemplate[tid][profileID] == nil {
					retByTemplate[tid][profileID] = map[string]bool{}
				}
				retByTemplate[tid][profileID][sessionID] = true
			case "plan_run_finished":
				st.runFinishes++
			case "plan_item_completed":
				st.completions[profileID+"\x00"+planID+"\x00"+problemID] = true
			}
		}
		if err == nil {
			err = rows.Err()
		}
		rows.Close()
		if err != nil {
			return fmt.Errorf("learning plans events: %w", err)
		}
	}

	type tvStats struct {
		views   int
		viewers map[string]bool
	}
	tvByTemplate := map[string]*tvStats{}
	tvRows, err := h.db.Pool().Query(ctx, `
select e.plan_id, e.profile_id::text
from platform.product_engagement_events e
where e.name='plan_template_viewed'
  and e.created_at >= $1 and e.created_at < $2`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("learning plans template views: %w", err)
	}
	for tvRows.Next() {
		var tid, pid string
		if err = tvRows.Scan(&tid, &pid); err != nil {
			break
		}
		if testSet[pid] {
			continue
		}
		tv := tvByTemplate[tid]
		if tv == nil {
			tv = &tvStats{viewers: map[string]bool{}}
			tvByTemplate[tid] = tv
		}
		tv.views++
		tv.viewers[pid] = true
	}
	if err == nil {
		err = tvRows.Err()
	}
	tvRows.Close()
	if err != nil {
		return fmt.Errorf("learning plans template views: %w", err)
	}

	solveRows, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.From, w.To, "")
	if err != nil {
		return fmt.Errorf("learning plans solves: %w", err)
	}
	type solveKey struct{ profileID, problemID string }
	solveTimes := map[solveKey][]time.Time{}
	for _, s := range solveRows {
		k := solveKey{s.ProfileID, s.ProblemID}
		solveTimes[k] = append(solveTimes[k], s.ConsumedAt)
	}

	abandonedCutoff := w.To.Add(-30 * 24 * time.Hour)
	for _, tmpl := range templates {
		if w.PlanID != "" && tmpl.ID != w.PlanID && !hasPlanForTemplate[tmpl.ID] {
			continue
		}
		var x engagementPlan
		x.ID = tmpl.ID
		x.Title = tmpl.Title
		if tv := tvByTemplate[tmpl.ID]; tv != nil {
			x.Views = tv.views
			x.Viewers = len(tv.viewers)
		}
		if st := evByTemplate[tmpl.ID]; st != nil {
			x.DetailViews = st.detailViews
			x.RunStarts = st.runStarts
			x.RunFinishes = st.runFinishes
			x.ItemCompletionsInPeriod = len(st.completions)
		}
		for _, sessSet := range retByTemplate[tmpl.ID] {
			if len(sessSet) > 1 {
				x.ReturningFollowers++
			}
		}

		starters, activeFollowers, abandonedFollowers, users := map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]bool{}
		verified := map[solveKey]bool{}
		progressSum := 0.0
		progressCount := 0
		for _, p := range trackedPlans {
			if p.SourceTemplateID != tmpl.ID {
				continue
			}
			users[p.OwnerProfileID] = true
			if !p.CreatedAt.Before(w.From) && p.CreatedAt.Before(w.To) {
				starters[p.OwnerProfileID] = true
			}
			if !p.UpdatedAt.Before(w.From) && p.UpdatedAt.Before(w.To) && p.CompletedItems < p.ItemCount {
				activeFollowers[p.OwnerProfileID] = true
			}
			if p.ItemCount > 0 && p.CompletedItems == p.ItemCount {
				x.Completions++
			}
			x.CompletedItems += p.CompletedItems
			if p.ItemCount > 0 {
				progressSum += float64(p.CompletedItems) / float64(p.ItemCount) * 100
				progressCount++
			}
			if p.ItemCount > 0 && p.CompletedItems < p.ItemCount &&
				p.UpdatedAt.Before(abandonedCutoff) && p.CreatedAt.Before(abandonedCutoff) {
				abandonedFollowers[p.OwnerProfileID] = true
			}
			minSolved := w.From
			if p.CreatedAt.After(minSolved) {
				minSolved = p.CreatedAt
			}
			for _, itemID := range p.ItemIDs {
				k := solveKey{p.OwnerProfileID, itemID}
				for _, at := range solveTimes[k] {
					if !at.Before(minSolved) && at.Before(w.To) {
						verified[k] = true
						break
					}
				}
			}
		}
		x.Starts = len(starters)
		x.ActiveFollowers = len(activeFollowers)
		x.AbandonedFollowers = len(abandonedFollowers)
		x.Users = len(users)
		x.VerifiedPlanProblems = len(verified)
		if progressCount > 0 {
			x.AverageProgressPct = progressSum / float64(progressCount)
		}
		out.Plans = append(out.Plans, x)
	}
	sort.Slice(out.Plans, func(i, j int) bool {
		a, b := out.Plans[i], out.Plans[j]
		if a.Starts != b.Starts {
			return a.Starts > b.Starts
		}
		if a.Views != b.Views {
			return a.Views > b.Views
		}
		return a.ID < b.ID
	})
	return nil
}
