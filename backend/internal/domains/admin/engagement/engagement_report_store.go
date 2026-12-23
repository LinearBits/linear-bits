package engagement

import (
	"context"
	"fmt"
	"sort"
	"time"
)

func (h *Handler) queryEngagementReport(ctx context.Context, w engagementWindow) (engagementReport, error) {
	out := engagementReport{
		Window: w,
		Events: []engagementEventCount{}, Features: []engagementFeatureCount{}, FeatureJourneys: []engagementFeatureJourney{}, FeatureResources: []engagementFeatureResource{}, Problems: []engagementProblem{},
		Rooms: []engagementRoom{}, Plans: []engagementPlan{}, Patterns: []engagementPattern{}, Navigation: []engagementNavigation{},
		Sections: []engagementSection{}, NavigationPaths: []engagementPath{},
		Definitions: map[string]string{
			"activeUsers":    "Signed-in, non-test accounts with consented engagement or server-recorded learning activity in the period.",
			"sessions":       "Distinct signed-in, non-test browser sessions with consented engagement events; duration is the interval between their first and last recorded events.",
			"attempts":       "Learner-reported graded submissions. Only verifiedSolves comes from consumed judge challenges.",
			"retention":      "The preceding period uses the same duration immediately before the selected period.",
			"featureShare":   "Eligible adopters divided by consented active learners with plan access in the selected period. New events record plan at arrival; legacy events use the current plan. Plan catalog changes are not versioned.",
			"eventRetention": "Consented engagement events default to 90-day retention, configurable from 30 to 365 days; older windows may have incomplete event-based measures.",
		},
	}
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return out, err
	}
	if err := h.requirePort("content", h.ports.Content != nil); err != nil {
		return out, err
	}
	testIDs, testSet, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return out, fmt.Errorf("engagement test profiles: %w", err)
	}
	patternProblemIDs, err := h.loadPatternProblemIDs(ctx, w.Pattern)
	if err != nil {
		return out, fmt.Errorf("engagement pattern catalog: %w", err)
	}
	if err := h.queryEngagementOverview(ctx, w, testIDs, testSet, &out.Overview); err != nil {
		return out, err
	}
	if err := h.queryEngagementUserInsights(ctx, w, &out.Overview); err != nil {
		return out, err
	}
	if err := h.queryEngagementTrends(ctx, w, &out); err != nil {
		return out, err
	}
	out.Scheduling, err = h.queryEngagementScheduling(ctx, w)
	if err != nil {
		return out, fmt.Errorf("engagement scheduling: %w", err)
	}
	if err := h.queryEngagementSessions(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementEventAndFeatureCounts(ctx, w, patternProblemIDs, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementFeatureJourneys(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementFeatureEligibility(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementProblems(ctx, w, testIDs, testSet, patternProblemIDs, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementCodingInsights(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementRooms(ctx, w, patternProblemIDs, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementRoomJourneys(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementPlans(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementPatterns(ctx, w, testIDs, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementNavigation(ctx, w, testIDs, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementNavigationDetail(ctx, w, &out); err != nil {
		return out, err
	}
	out.Feedback, err = h.queryFeedbackAnalysis(ctx, w)
	if err != nil {
		return out, err
	}
	out.Email, err = h.queryEngagementEmailMetrics(ctx, w)
	if err != nil {
		return out, err
	}
	if err := h.queryEngagementJourneys(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementMonetization(ctx, w, &out); err != nil {
		return out, err
	}
	return out, nil
}

func (h *Handler) queryEngagementOverview(ctx context.Context, w engagementWindow, testIDs []string, testSet map[string]bool, out *engagementOverview) error {
	signups, err := h.ports.Profiles.SignupStats(ctx, w.From, w.To, w.PreviousFrom)
	if err != nil {
		return fmt.Errorf("engagement overview: %w", err)
	}
	out.RegisteredUsers = signups.RegisteredUsers
	out.NewUsers = signups.NewUsers
	out.PreviousNewUsers = signups.PreviousNewUsers

	dauCutoff := w.To.Add(-24 * time.Hour)
	wauCutoff := w.To.Add(-7 * 24 * time.Hour)
	mauCutoff := w.To.Add(-30 * 24 * time.Hour)
	minAt := w.PreviousFrom
	if mauCutoff.Before(minAt) {
		minAt = mauCutoff
	}

	active, consented, prev, dau, wau, mau := map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]bool{}
	allIDs := map[string]bool{}
	type sessKey struct{ profileID, sessionID string }
	type sessSpan struct{ started, ended time.Time }
	spans := map[sessKey]sessSpan{}

	rows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.session_id::text, e.name, e.created_at
from public.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2`, minAt, w.To)
	if err != nil {
		return fmt.Errorf("engagement overview: %w", err)
	}
	for rows.Next() {
		var pid, sid, name string
		var at time.Time
		if err = rows.Scan(&pid, &sid, &name, &at); err != nil {
			break
		}
		allIDs[pid] = true
		if !at.Before(w.From) {
			active[pid] = true
			consented[pid] = true
			if !testSet[pid] && name == "sign_in" {
				out.Logins++
			}
			k := sessKey{profileID: pid, sessionID: sid}
			sp, ok := spans[k]
			if !ok {
				sp = sessSpan{started: at, ended: at}
			} else {
				if at.Before(sp.started) {
					sp.started = at
				}
				if at.After(sp.ended) {
					sp.ended = at
				}
			}
			spans[k] = sp
		} else if !at.Before(w.PreviousFrom) {
			prev[pid] = true
		}
		if !at.Before(mauCutoff) {
			mau[pid] = true
			if !at.Before(wauCutoff) {
				wau[pid] = true
			}
			if !at.Before(dauCutoff) {
				dau[pid] = true
			}
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement overview: %w", err)
	}

	activity, err := h.ports.Learning.ActivityDaysInRange(ctx, minAt, w.To)
	if err != nil {
		return fmt.Errorf("engagement overview activity: %w", err)
	}
	for _, d := range activity {
		allIDs[d.ProfileID] = true
		if !d.FirstAt.Before(w.From) {
			active[d.ProfileID] = true
		} else if !d.FirstAt.Before(w.PreviousFrom) {
			prev[d.ProfileID] = true
		}
		if !d.FirstAt.Before(mauCutoff) {
			mau[d.ProfileID] = true
			if !d.FirstAt.Before(wauCutoff) {
				wau[d.ProfileID] = true
			}
			if !d.FirstAt.Before(dauCutoff) {
				dau[d.ProfileID] = true
			}
		}
	}

	meta, err := h.loadProfileMetaMap(ctx, allIDs)
	if err != nil {
		return fmt.Errorf("engagement overview profiles: %w", err)
	}
	_ = testIDs
	isCounted := func(pid string) bool {
		m, ok := meta[pid]
		return ok && !m.IsAnonymous && !m.IsTest
	}
	for pid := range active {
		if isCounted(pid) {
			out.ActiveUsers++
			if meta[pid].CreatedAt.Before(w.From) {
				out.ReturningUsers++
			}
		}
	}
	for pid := range consented {
		if isCounted(pid) {
			out.ConsentedActiveUsers++
		}
	}
	for pid := range prev {
		if isCounted(pid) {
			out.PreviousActiveUsers++
		}
	}
	for pid := range dau {
		if isCounted(pid) {
			out.DAU++
		}
	}
	for pid := range wau {
		if isCounted(pid) {
			out.WAU++
		}
	}
	for pid := range mau {
		if isCounted(pid) {
			out.MAU++
		}
	}
	totalMinutes := 0.0
	for k, sp := range spans {
		if isCounted(k.profileID) {
			out.Sessions++
			totalMinutes += sp.ended.Sub(sp.started).Minutes()
		}
	}
	if out.Sessions > 0 {
		out.ObservedSessionMinutes = totalMinutes / float64(out.Sessions)
	}
	return nil
}

func (h *Handler) queryEngagementEventAndFeatureCounts(ctx context.Context, w engagementWindow, patternProblemIDs []string, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.session_id::text, e.name, e.feature, e.action, e.outcome
from public.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2
  and ($3='' or e.problem_id=$3)
  and ($4='' or e.pattern=$4 or e.problem_id = any($6::text[]))
  and ($5='' or e.plan_id=$5)`,
		w.From, w.To, w.ProblemID, w.Pattern, w.PlanID, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("engagement events: %w", err)
	}
	type rawEvent struct {
		profileID, sessionID, name, feature, action, outcome string
	}
	raws := []rawEvent{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r rawEvent
		if err = rows.Scan(&r.profileID, &r.sessionID, &r.name, &r.feature, &r.action, &r.outcome); err != nil {
			break
		}
		raws = append(raws, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement events: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("engagement events profiles: %w", err)
	}

	type evKey struct{ name, feature, action, outcome string }
	type evAgg struct {
		uses     int
		users    map[string]bool
		sessions map[string]bool
	}
	evMap := map[evKey]*evAgg{}
	type ftKey struct{ name, action string }
	type ftAgg struct {
		uses  int
		users map[string]bool
	}
	ftMap := map[ftKey]*ftAgg{}

	for _, r := range raws {
		m, ok := meta[r.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		ek := evKey{r.name, r.feature, r.action, r.outcome}
		ea := evMap[ek]
		if ea == nil {
			ea = &evAgg{users: map[string]bool{}, sessions: map[string]bool{}}
			evMap[ek] = ea
		}
		ea.uses++
		ea.users[r.profileID] = true
		ea.sessions[r.sessionID] = true

		for _, fk := range []ftKey{{r.name, r.action}, {r.name, "*"}} {
			fa := ftMap[fk]
			if fa == nil {
				fa = &ftAgg{users: map[string]bool{}}
				ftMap[fk] = fa
			}
			fa.uses++
			fa.users[r.profileID] = true
		}
	}

	for k, v := range evMap {
		out.Events = append(out.Events, engagementEventCount{
			Name: k.name, Feature: k.feature, Action: k.action, Outcome: k.outcome,
			Uses: v.uses, Users: len(v.users), Sessions: len(v.sessions),
		})
	}
	sort.Slice(out.Events, func(i, j int) bool {
		a, b := out.Events[i], out.Events[j]
		if a.Uses != b.Uses {
			return a.Uses > b.Uses
		}
		if a.Name != b.Name {
			return a.Name < b.Name
		}
		if a.Feature != b.Feature {
			return a.Feature < b.Feature
		}
		if a.Action != b.Action {
			return a.Action < b.Action
		}
		return a.Outcome < b.Outcome
	})

	for k, v := range ftMap {
		out.Features = append(out.Features, engagementFeatureCount{
			Name: k.name, Action: k.action, Uses: v.uses, Users: len(v.users),
		})
	}
	sort.Slice(out.Features, func(i, j int) bool {
		return out.Features[i].Uses > out.Features[j].Uses
	})
	return nil
}
