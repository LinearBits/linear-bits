package admin

import (
	"context"
	"log/slog"
	"sort"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// userLearningView is the response shape; every top-level key is always
// present so the console can tell an empty block from a dropped response.
type userLearningView struct {
	ProfileID   string         `json:"profileId"`
	Progress    map[string]any `json:"progress"`
	Enrollments map[string]any `json:"enrollments"`
	Reviews     map[string]any `json:"reviews"`
	Counts      map[string]any `json:"counts"`
	Mail        map[string]any `json:"mail"`
	Terms       map[string]any `json:"terms"`
	Identities  map[string]any `json:"identities"`
	Referral    map[string]any `json:"referral"`
	Usage       map[string]any `json:"usage"`
}

func unavailableBlock() map[string]any { return map[string]any{"available": false} }

// dailyStreakFrom mirrors learning.dailyStreak: days are distinct UTC days in
// descending order; a streak must reach today or yesterday to count.
func dailyStreakFrom(days []time.Time, today time.Time) int {
	if len(days) == 0 {
		return 0
	}
	streak := 0
	var expected time.Time
	for _, day := range days {
		if streak == 0 {
			if int(today.Sub(day).Hours()/24) > 1 {
				return 0
			}
			streak = 1
			expected = day.AddDate(0, 0, -1)
			continue
		}
		if day.Equal(expected) {
			streak++
			expected = expected.AddDate(0, 0, -1)
			continue
		}
		if day.After(expected) {
			continue
		}
		break
	}
	return streak
}

// learningCountTables maps each count to its table and owner column. Values
// are compile-time constants; they are interpolated, never request input.
var learningCountTables = []struct{ key, table, owner string }{
	{"notes", "public.learning_notes", "profile_id"},
	{"bookmarks", "public.bookmarks", "profile_id"},
	{"tags", "public.learner_problem_tags", "profile_id"},
	{"studyCanvases", "public.problem_canvases", "profile_id"},
	{"prepPlans", "public.prep_plans", "owner_profile_id"},
	{"credentials", "public.credentials", "profile_id"},
	{"submissions", "public.problem_submissions", "profile_id"},
}

// ---- usage ------------------------------------------------------------------

// learningUsageBlock answers what the learner's own /api/billing/usage would:
// the same engine resolve for the target profile, the same balance read, with
// each meter's reset period from the catalog definition.
func (h *Handler) learningUsageBlock(ctx context.Context, profileID string) (map[string]any, error) {
	if h.engine == nil || h.profiles == nil {
		return unavailableBlock(), nil
	}
	target, err := h.profiles.ProfileByID(ctx, profileID)
	if err != nil {
		return nil, err
	}
	if target == nil {
		return unavailableBlock(), nil
	}
	opts := entitlementkit.ResolveOptions{
		ProfileID: target.ID, PlanID: target.PlanID,
		SubscriptionStatus: target.SubscriptionStatus,
		CurrentPeriodEnd:   target.CurrentPeriodEnd, IsAdmin: target.HasStaffEntitlements(),
	}
	if h.billing != nil {
		state, err := h.billing.GetByProfileID(ctx, target.ID)
		if err != nil {
			return nil, err
		}
		if state != nil {
			opts.PlanID, opts.SubscriptionStatus, opts.CurrentPeriodEnd = state.AccessPlan(time.Now())
		}
	}
	res, err := h.engine.Resolve(ctx, opts)
	if err != nil {
		slog.WarnContext(ctx, "admin: learning usage resolve failed", "profile", profileID, "error", err)
		return unavailableBlock(), nil
	}
	keys := make([]string, 0, len(res.Limits))
	wanted := map[string]int{}
	for key, lim := range res.Limits {
		keys = append(keys, key)
		if lim != entitlementkit.Unlimited {
			wanted[key] = 0
			if key == entitlementkit.MeterJobApplies {
				wanted[key] = lim
			}
		}
	}
	sort.Strings(keys)
	balances := map[string]int{}
	if len(wanted) > 0 {
		balances, err = h.engine.Balances(ctx, target.ID, wanted)
		if err != nil {
			return nil, err
		}
	}
	now := time.Now().UTC()
	meters := make([]map[string]any, 0, len(keys))
	for _, key := range keys {
		lim := res.Limits[key]
		period := ""
		if def, ok := h.engine.Entitlement(ctx, key); ok {
			period = entitlementkit.NormalizeAllowancePeriod(def.ResetPeriod)
		}
		m := map[string]any{
			"meter": key, "unlimited": lim == entitlementkit.Unlimited,
			"limit": nil, "used": 0, "remaining": nil, "period": period, "resetsAt": nil,
		}
		if lim != entitlementkit.Unlimited {
			bal := balances[key]
			used := 0
			if lim > 0 {
				used = max(lim-bal, 0)
			}
			m["limit"], m["used"], m["remaining"] = lim, used, bal
			if period != "" {
				_, resetsAt := entitlementkit.AllowancePeriodRef(period, now)
				m["resetsAt"] = resetsAt
			}
		}
		meters = append(meters, m)
	}
	return map[string]any{"available": true, "effectivePlan": res.EffectivePlan, "meters": meters}, nil
}
