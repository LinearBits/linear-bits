package engagement

import (
	"context"
	"fmt"
	"sort"
	"time"
)

type engagementDay struct {
	Day            string `json:"day"`
	ActiveUsers    int    `json:"activeUsers"`
	NewUsers       int    `json:"newUsers"`
	VerifiedSolves int    `json:"verifiedSolves"`
	Feedback       int    `json:"feedback"`
}

type engagementFunnelStep struct {
	Step  string `json:"step"`
	Users int    `json:"users"`
}

type engagementCohort struct {
	Week         string `json:"week"`
	Users        int    `json:"users"`
	FirstRun7d   *int   `json:"firstRun7d"`
	FirstSolve7d *int   `json:"firstSolve7d"`
	Week1        *int   `json:"week1"`
	Week2        *int   `json:"week2"`
	Week3        *int   `json:"week3"`
}

func (h *Handler) queryEngagementJourneys(ctx context.Context, w engagementWindow, out *engagementReport) error {
	out.Daily, out.Funnel, out.Cohorts = []engagementDay{}, []engagementFunnelStep{}, []engagementCohort{}
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return err
	}
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return err
	}
	if err := h.requirePort("feedback", h.ports.Feedback != nil); err != nil {
		return err
	}
	testIDs, testSet, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return fmt.Errorf("engagement journeys test profiles: %w", err)
	}
	if err := h.queryEngagementDaily(ctx, w, testIDs, out); err != nil {
		return err
	}
	if err := h.queryEngagementFunnel(ctx, w, testIDs, testSet, out); err != nil {
		return err
	}
	return h.queryEngagementCohorts(ctx, w, testIDs, out)
}

func (h *Handler) queryEngagementDaily(ctx context.Context, w engagementWindow, testIDs []string, out *engagementReport) error {
	pool := h.db.Pool()
	activeByDay := map[string]map[string]bool{}
	allIDs := map[string]bool{}
	rows, err := pool.Query(ctx, `
select (e.created_at at time zone 'UTC')::date, e.profile_id::text
from platform.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement daily: %w", err)
	}
	for rows.Next() {
		var day time.Time
		var pid string
		if err = rows.Scan(&day, &pid); err != nil {
			break
		}
		dk := day.Format("2006-01-02")
		if activeByDay[dk] == nil {
			activeByDay[dk] = map[string]bool{}
		}
		activeByDay[dk][pid] = true
		allIDs[pid] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement daily: %w", err)
	}
	actDays, err := h.ports.Learning.ActivityDaysInRange(ctx, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement daily activity: %w", err)
	}
	for _, d := range actDays {
		if activeByDay[d.Day] == nil {
			activeByDay[d.Day] = map[string]bool{}
		}
		activeByDay[d.Day][d.ProfileID] = true
		allIDs[d.ProfileID] = true
	}
	meta, err := h.loadProfileMetaMap(ctx, allIDs)
	if err != nil {
		return fmt.Errorf("engagement daily profiles: %w", err)
	}
	signups, err := h.ports.Profiles.DailySignups(ctx, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement daily signups: %w", err)
	}
	feedbackCounts, err := h.ports.Feedback.DailyCounts(ctx, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement daily feedback: %w", err)
	}
	solves, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.From, w.To, "")
	if err != nil {
		return fmt.Errorf("engagement daily solves: %w", err)
	}
	solvesByDay := map[string]map[string]bool{}
	for _, s := range solves {
		dk := s.ConsumedAt.UTC().Format("2006-01-02")
		if solvesByDay[dk] == nil {
			solvesByDay[dk] = map[string]bool{}
		}
		solvesByDay[dk][s.ProfileID+"\x00"+s.ProblemID] = true
	}
	startDay := w.From.UTC().Truncate(24 * time.Hour)
	endDay := w.To.Add(-time.Microsecond).UTC().Truncate(24 * time.Hour)
	for d := startDay; !d.After(endDay); d = d.AddDate(0, 0, 1) {
		dk := d.Format("2006-01-02")
		activeCount := 0
		for pid := range activeByDay[dk] {
			if m, ok := meta[pid]; ok && !m.IsTest && !m.IsAnonymous {
				activeCount++
			}
		}
		out.Daily = append(out.Daily, engagementDay{
			Day: dk, ActiveUsers: activeCount, NewUsers: signups[dk],
			VerifiedSolves: len(solvesByDay[dk]), Feedback: feedbackCounts[dk],
		})
	}
	return nil
}

func (h *Handler) queryEngagementFunnel(ctx context.Context, w engagementWindow, testIDs []string, testSet map[string]bool, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
with entrants as (
  select e.profile_id, min(e.created_at) at
  from platform.product_engagement_events e
  where not (e.profile_id = any($3::uuid[]))
    and e.name='onboarding_step_view' and e.action='room'
    and e.created_at >= $1 and e.created_at < $2
  group by e.profile_id
)
select entrant.profile_id::text, room_done.at, done_view.at, app_entry.at, first_problem.at
from entrants entrant
left join lateral (
  select min(e.created_at) at from platform.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='onboarding_room_complete'
    and e.created_at >= entrant.at and e.created_at < $2
) room_done on true
left join lateral (
  select min(e.created_at) at from platform.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='onboarding_step_view' and e.action='done'
    and e.created_at >= room_done.at and e.created_at < $2
) done_view on true
left join lateral (
  select min(e.created_at) at from platform.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='screen_view' and e.section not in ('','onboarding')
    and e.created_at >= done_view.at and e.created_at < $2
) app_entry on true
left join lateral (
  select min(e.created_at) at from platform.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='problem_opened'
    and e.created_at >= app_entry.at and e.created_at < $2
) first_problem on true`, w.From, w.To, testIDs)
	if err != nil {
		return fmt.Errorf("engagement funnel: %w", err)
	}
	type entrantRow struct {
		profileID                                 string
		roomDone, doneView, appEntry, firstProb *time.Time
	}
	entrants := []entrantRow{}
	for rows.Next() {
		var r entrantRow
		if err = rows.Scan(&r.profileID, &r.roomDone, &r.doneView, &r.appEntry, &r.firstProb); err != nil {
			break
		}
		entrants = append(entrants, r)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement funnel: %w", err)
	}
	actDays, err := h.ports.Learning.ActivityDaysInRange(ctx, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement funnel activity: %w", err)
	}
	runsByUser := map[string][]time.Time{}
	for _, d := range actDays {
		if d.Kind == "run" && !testSet[d.ProfileID] {
			runsByUser[d.ProfileID] = append(runsByUser[d.ProfileID], d.FirstAt)
		}
	}
	solves, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.From, w.To, "")
	if err != nil {
		return fmt.Errorf("engagement funnel solves: %w", err)
	}
	solvesByUser := map[string][]time.Time{}
	for _, s := range solves {
		solvesByUser[s.ProfileID] = append(solvesByUser[s.ProfileID], s.ConsumedAt)
	}
	var roomViewed, roomAnswered, doneViewed, appEntry, firstProblem, firstRun, firstSolve int
	for _, r := range entrants {
		roomViewed++
		if r.roomDone != nil {
			roomAnswered++
		}
		if r.doneView != nil {
			doneViewed++
		}
		if r.appEntry != nil {
			appEntry++
		}
		if r.firstProb == nil {
			continue
		}
		firstProblem++
		var minRun *time.Time
		for _, at := range runsByUser[r.profileID] {
			if !at.Before(*r.firstProb) && at.Before(w.To) {
				if minRun == nil || at.Before(*minRun) {
					t := at
					minRun = &t
				}
			}
		}
		if minRun == nil {
			continue
		}
		firstRun++
		for _, at := range solvesByUser[r.profileID] {
			if !at.Before(*minRun) && at.Before(w.To) {
				firstSolve++
				break
			}
		}
	}
	out.Funnel = []engagementFunnelStep{
		{Step: "Onboarding room viewed", Users: roomViewed},
		{Step: "Room recall answered", Users: roomAnswered},
		{Step: "Finish screen viewed", Users: doneViewed},
		{Step: "Entered app", Users: appEntry},
		{Step: "First problem opened", Users: firstProblem},
		{Step: "First code run", Users: firstRun},
		{Step: "First verified solve", Users: firstSolve},
	}
	return nil
}

func (h *Handler) queryEngagementCohorts(ctx context.Context, w engagementWindow, testIDs []string, out *engagementReport) error {
	since := w.From.Add(-7 * 7 * 24 * time.Hour)
	profiles, err := h.ports.Profiles.ListCohortProfiles(ctx, since, w.To)
	if err != nil {
		return fmt.Errorf("engagement cohorts: %w", err)
	}
	if len(profiles) == 0 {
		return nil
	}
	actDaysByUser := map[string]map[string]bool{}
	evRows, err := h.db.Pool().Query(ctx, `
select distinct e.profile_id::text, (e.created_at at time zone 'UTC')::date
from platform.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2`, since, w.To)
	if err != nil {
		return fmt.Errorf("engagement cohorts events: %w", err)
	}
	for evRows.Next() {
		var pid string
		var day time.Time
		if err = evRows.Scan(&pid, &day); err != nil {
			break
		}
		if actDaysByUser[pid] == nil {
			actDaysByUser[pid] = map[string]bool{}
		}
		actDaysByUser[pid][day.Format("2006-01-02")] = true
	}
	if err == nil {
		err = evRows.Err()
	}
	evRows.Close()
	if err != nil {
		return fmt.Errorf("engagement cohorts events: %w", err)
	}
	actDays, err := h.ports.Learning.CohortActivityDays(ctx, since, w.To)
	if err != nil {
		return fmt.Errorf("engagement cohorts activity: %w", err)
	}
	runsByUser := map[string][]time.Time{}
	for _, d := range actDays {
		if actDaysByUser[d.ProfileID] == nil {
			actDaysByUser[d.ProfileID] = map[string]bool{}
		}
		actDaysByUser[d.ProfileID][d.Day] = true
		if d.Kind == "run" {
			runsByUser[d.ProfileID] = append(runsByUser[d.ProfileID], d.FirstAt)
		}
	}
	solves, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, since, w.To, "")
	if err != nil {
		return fmt.Errorf("engagement cohorts solves: %w", err)
	}
	solvesByUser := map[string][]time.Time{}
	for _, s := range solves {
		solvesByUser[s.ProfileID] = append(solvesByUser[s.ProfileID], s.ConsumedAt)
	}
	byWeek := map[string][]CohortProfile{}
	for _, p := range profiles {
		byWeek[p.Week] = append(byWeek[p.Week], p)
	}
	weeks := make([]string, 0, len(byWeek))
	for wk := range byWeek {
		weeks = append(weeks, wk)
	}
	sort.Sort(sort.Reverse(sort.StringSlice(weeks)))
	if len(weeks) > 12 {
		weeks = weeks[:12]
	}
	toDate := w.To.UTC().Truncate(24 * time.Hour)
	for _, wk := range weeks {
		members := byWeek[wk]
		weekStart, _ := time.Parse("2006-01-02", wk)
		c := engagementCohort{Week: wk, Users: len(members)}
		ranCount, solveCount, w1, w2, w3 := 0, 0, 0, 0, 0
		for _, m := range members {
			end7 := m.CreatedAt.Add(7 * 24 * time.Hour)
			if w.To.Before(end7) {
				end7 = w.To
			}
			for _, at := range runsByUser[m.ID] {
				if !at.Before(m.CreatedAt) && at.Before(end7) {
					ranCount++
					break
				}
			}
			for _, at := range solvesByUser[m.ID] {
				if !at.Before(m.CreatedAt) && at.Before(end7) {
					solveCount++
					break
				}
			}
			var has1, has2, has3 bool
			for ds := range actDaysByUser[m.ID] {
				d, err := time.Parse("2006-01-02", ds)
				if err != nil {
					continue
				}
				diff := int(d.Sub(weekStart).Hours() / 24)
				if diff >= 7 && diff < 14 {
					has1 = true
				} else if diff >= 14 && diff < 21 {
					has2 = true
				} else if diff >= 21 && diff < 28 {
					has3 = true
				}
			}
			if has1 {
				w1++
			}
			if has2 {
				w2++
			}
			if has3 {
				w3++
			}
		}
		if !weekStart.AddDate(0, 0, 14).After(toDate) {
			c.FirstRun7d = &ranCount
			c.FirstSolve7d = &solveCount
			c.Week1 = &w1
		}
		if !weekStart.AddDate(0, 0, 21).After(toDate) {
			c.Week2 = &w2
		}
		if !weekStart.AddDate(0, 0, 28).After(toDate) {
			c.Week3 = &w3
		}
		out.Cohorts = append(out.Cohorts, c)
	}
	return nil
}
