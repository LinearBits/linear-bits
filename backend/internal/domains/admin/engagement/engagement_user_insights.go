package engagement

import (
	"context"
	"fmt"
	"time"
)

func (h *Handler) queryEngagementUserInsights(ctx context.Context, w engagementWindow, out *engagementOverview) error {
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return err
	}
	if err := h.requirePort("profiles", h.ports.Profiles != nil); err != nil {
		return err
	}
	recentCutoff := w.To.Add(-30 * 24 * time.Hour)
	minAt := w.PreviousFrom
	if recentCutoff.Before(minAt) {
		minAt = recentCutoff
	}

	rows, err := h.db.Pool().Query(ctx, `
select e.profile_id::text, e.created_at
from platform.product_engagement_events e
where e.created_at >= $1 and e.created_at < $2`, minAt, w.To)
	if err != nil {
		return fmt.Errorf("engagement user insights events: %w", err)
	}
	currActive := map[string]bool{}
	prevActive := map[string]bool{}
	recentActive := map[string]bool{}
	for rows.Next() {
		var pid string
		var at time.Time
		if err = rows.Scan(&pid, &at); err != nil {
			break
		}
		if !at.Before(w.From) {
			currActive[pid] = true
		} else if !at.Before(w.PreviousFrom) {
			prevActive[pid] = true
		}
		if !at.Before(recentCutoff) {
			recentActive[pid] = true
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement user insights events: %w", err)
	}

	activity, err := h.ports.Learning.ActivityDaysInRange(ctx, minAt, w.To)
	if err != nil {
		return fmt.Errorf("engagement user insights activity: %w", err)
	}
	runDays := map[string]map[string]bool{}
	for _, d := range activity {
		if !d.FirstAt.Before(w.From) {
			currActive[d.ProfileID] = true
			if d.Kind == "run" {
				if runDays[d.ProfileID] == nil {
					runDays[d.ProfileID] = map[string]bool{}
				}
				runDays[d.ProfileID][d.Day] = true
			}
		} else if !d.FirstAt.Before(w.PreviousFrom) {
			prevActive[d.ProfileID] = true
		}
		if !d.FirstAt.Before(recentCutoff) {
			recentActive[d.ProfileID] = true
		}
	}

	meta, err := h.loadProfileMetaMap(ctx, currActive, prevActive, recentActive)
	if err != nil {
		return fmt.Errorf("engagement user insights profiles: %w", err)
	}
	for pid := range currActive {
		if !prevActive[pid] {
			continue
		}
		if m, ok := meta[pid]; ok && !m.IsAnonymous && !m.IsTest {
			out.RetainedUsers++
		}
	}
	for pid, days := range runDays {
		if len(days) < 2 {
			continue
		}
		if m, ok := meta[pid]; ok && !m.IsAnonymous && !m.IsTest {
			out.ConsistentPracticeUsers++
		}
	}

	inactive, err := h.ports.Profiles.CountInactiveBefore(ctx, recentCutoff, toKeys(recentActive))
	if err != nil {
		return fmt.Errorf("engagement inactive users: %w", err)
	}
	out.InactiveUsers30D = inactive

	newProfiles, err := h.ports.Profiles.ListNewProfiles(ctx, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement signup returners: %w", err)
	}
	if len(newProfiles) > 0 {
		ids := make([]string, len(newProfiles))
		afterTimes := make([]time.Time, len(newProfiles))
		for i, p := range newProfiles {
			ids[i] = p.ID
			afterTimes[i] = p.CreatedAt.Add(24 * time.Hour)
		}
		returned := map[string]bool{}
		evRows, err := h.db.Pool().Query(ctx, `
select distinct u.profile_id::text
from unnest($1::uuid[], $2::timestamptz[]) as u(profile_id, after_at)
where exists (
  select 1 from platform.product_engagement_events e
  where e.profile_id = u.profile_id
    and e.created_at >= u.after_at
    and e.created_at < $3
)`, ids, afterTimes, w.To)
		if err != nil {
			return fmt.Errorf("engagement signup returner events: %w", err)
		}
		for evRows.Next() {
			var id string
			if err = evRows.Scan(&id); err != nil {
				break
			}
			returned[id] = true
		}
		if err == nil {
			err = evRows.Err()
		}
		evRows.Close()
		if err != nil {
			return fmt.Errorf("engagement signup returner events: %w", err)
		}
		actReturned, err := h.ports.Learning.ActivityProfileIDsAfter(ctx, ids, afterTimes, w.To)
		if err != nil {
			return fmt.Errorf("engagement signup returner activity: %w", err)
		}
		for id := range actReturned {
			returned[id] = true
		}
		out.SignupReturners = len(returned)
	}

	if out.ConsentedActiveUsers > 0 {
		out.SessionsPerConsentedUser = float64(out.Sessions) / float64(out.ConsentedActiveUsers)
		out.LoginsPerConsentedUser = float64(out.Logins) / float64(out.ConsentedActiveUsers)
	}
	return nil
}
