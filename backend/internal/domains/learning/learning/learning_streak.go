package learning

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// The one learning day streak (gap analysis C1, C2, B12).
//
// A day counts when the server accepted a learning write from the learner on
// it (learning_activity_days; see activity_days.go). Days are the learner's
// own calendar: the zone their client sends as ?tz=, else the zone it last
// sent (learning_activity_time_zones), else UTC. Streak freezes bridge a
// missed day without counting as one. GET /api/learning/streak serves it to
// the dashboard, the habit strip, Analytics and mobile; RewardEvidence uses
// the same days, zone and freezes for the streak badges and the certificate
// day_streak requirement, so every surface shows one number.

// streakWindowDays is how far back the streak, its best run and the day set
// reach. A longer streak is capped here.
const streakWindowDays = dailyStreakScan

// ActivityDayCount is one active local day and how many learning writes the
// server accepted on it.
type ActivityDayCount struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}

// StreakFreezeState is the learner's streak-freeze allowance.
type StreakFreezeState struct {
	// Dates are the frozen local days in the window, newest first.
	Dates            []string `json:"dates"`
	MonthlyAllowance int      `json:"monthlyAllowance"`
	UsedThisMonth    int      `json:"usedThisMonth"`
	TokensAvailable  int      `json:"tokensAvailable"`
}

// LearningStreakResponse is GET /api/learning/streak.
type LearningStreakResponse struct {
	// TimeZone is the IANA zone the days are counted in.
	TimeZone string `json:"timeZone"`
	// Today is the current date in TimeZone (YYYY-MM-DD).
	Today string `json:"today"`
	// Streak is the consecutive active days ending today or yesterday, with
	// frozen days bridging gaps (a frozen day is not counted itself).
	Streak int `json:"streak"`
	// BestStreak is the longest such run in the window.
	BestStreak   int  `json:"bestStreak"`
	ActiveToday  bool `json:"activeToday"`
	ActiveDays30 int  `json:"activeDays30"`
	// LastActiveDay is absent before the first activity.
	LastActiveDay string `json:"lastActiveDay,omitempty"`
	// Days is every active day in the window, newest first: the heatmap.
	Days    []ActivityDayCount `json:"days"`
	Freezes StreakFreezeState  `json:"freezes"`
}

// activityDayCounter is the optional ActivityDayStore method that adds each
// day's count. A store without it reports one event per active day.
type activityDayCounter interface {
	ListActivityDayCounts(ctx context.Context, profileID string, since time.Time, loc *time.Location) ([]ActivityDayCount, error)
}

// learnerZoneStore remembers the zone the learner's client last reported.
type learnerZoneStore interface {
	ActivityTimeZone(ctx context.Context, profileID string) (string, error)
	SaveActivityTimeZone(ctx context.Context, profileID, zone string) error
}

// readLearnerZone resolves the request's ?tz= (without persisting it), else
// the stored zone, else UTC.
func readLearnerZone(ctx context.Context, h *Handler, profileID string, r *http.Request) *time.Location {
	if loc, ok := requestLocation(r); ok {
		return loc
	}
	return storedLearnerZone(ctx, h, profileID)
}

func storedLearnerZone(ctx context.Context, h *Handler, profileID string) *time.Location {
	zones, _ := h.activityDays.(learnerZoneStore)
	if zones != nil {
		zone, err := zones.ActivityTimeZone(ctx, profileID)
		if err != nil {
			slog.WarnContext(ctx, "learning: learner time zone unavailable; counting UTC days", "error", err)
		} else if loc, ok := parseLearnerZone(zone); ok {
			return loc
		}
	}
	return time.UTC
}

func saveLearnerZone(ctx context.Context, h *Handler, profileID string, loc *time.Location) {
	zones, _ := h.activityDays.(learnerZoneStore)
	if zones == nil || loc == nil {
		return
	}
	if err := zones.SaveActivityTimeZone(ctx, profileID, loc.String()); err != nil {
		slog.WarnContext(ctx, "learning: learner time zone not saved", "error", err)
	}
}

// learnerZone is the calendar a streak request is counted on: the request's
// ?tz= (remembered as the learner's zone when it changed), else the stored
// zone, else UTC.
func (h *Handler) learnerZone(ctx context.Context, profileID string, r *http.Request) *time.Location {
	if loc, ok := requestLocation(r); ok {
		saveLearnerZone(ctx, h, profileID, loc)
		return loc
	}
	return storedLearnerZone(ctx, h, profileID)
}

// streakFreezeAllowance is the learner's monthly freeze allowance and the
// source a freeze they spend is recorded under. Reads the DB-driven
// `streak_freezes` meter when configured, falling back to 1 (Free/Starter) or
// 4 (Pro) if the registry predates the meter rule.
func (h *Handler) streakFreezeAllowance(ctx context.Context, p *identitykit.Profile) (int, string, error) {
	if h.engine == nil {
		return freeMonthlyStreakFreezes, "starter", nil
	}
	resolved, err := h.engine.ResolveProfile(ctx, p)
	if err != nil {
		return 0, "", err
	}
	if resolved != nil {
		if lim, ok := resolved.Limits[entitlementkit.MeterStreakFreezes]; ok {
			if lim == entitlementkit.Unlimited {
				return 31, "pro_monthly", nil
			}
			if lim >= 0 {
				source := "starter"
				if resolved.EffectivePlan == "pro" || p.HasStaffEntitlements() || lim > freeMonthlyStreakFreezes {
					source = "pro_monthly"
				}
				return lim, source, nil
			}
		}
		if resolved.EffectivePlan == "pro" || p.HasStaffEntitlements() {
			return paidMonthlyStreakFreezes, "pro_monthly", nil
		}
	}
	return freeMonthlyStreakFreezes, "starter", nil
}

// learningStreak reads the learner's days and freezes and applies the rule.
// allowance only shapes the freeze state it reports.
func (h *Handler) learningStreak(
	ctx context.Context, profileID string, loc *time.Location, now time.Time, allowance int,
) (LearningStreakResponse, error) {
	if loc == nil {
		loc = time.UTC
	}
	today := civilDay(now, loc)
	since := today.AddDate(0, 0, -streakWindowDays)
	counts, err := h.activityDayCounts(ctx, profileID, since, loc)
	if err != nil {
		return LearningStreakResponse{}, err
	}
	days := make([]time.Time, 0, len(counts))
	for _, c := range counts {
		if day, err := time.Parse(dayLayout, c.Date); err == nil {
			days = append(days, day)
		}
	}
	var freezes []time.Time
	used := 0
	if store, ok := h.repo.(StreakFreezeStore); ok {
		if freezes, err = store.ListStreakFreezes(ctx, profileID, since); err != nil {
			return LearningStreakResponse{}, err
		}
		if used, err = store.CountStreakFreezesSpent(ctx, profileID, now, time.UTC); err != nil {
			return LearningStreakResponse{}, err
		}
	}
	current, best := streakFromDays(days, freezes, today)
	out := LearningStreakResponse{
		TimeZone:     loc.String(),
		Today:        today.Format(dayLayout),
		Streak:       current,
		BestStreak:   best,
		ActiveDays30: activeDaysWithin(days, today, 30),
		Days:         counts,
		Freezes: StreakFreezeState{
			Dates:            make([]string, 0, len(freezes)),
			MonthlyAllowance: allowance,
			UsedThisMonth:    used,
			TokensAvailable:  max(0, allowance-used),
		},
	}
	if len(days) > 0 {
		out.LastActiveDay = days[0].Format(dayLayout)
		out.ActiveToday = days[0].Equal(today)
	}
	for _, f := range freezes {
		out.Freezes.Dates = append(out.Freezes.Dates, f.Format(dayLayout))
	}
	return out, nil
}

func (h *Handler) activityDayCounts(
	ctx context.Context, profileID string, since time.Time, loc *time.Location,
) ([]ActivityDayCount, error) {
	if h.activityDays == nil {
		return []ActivityDayCount{}, nil
	}
	if counter, ok := h.activityDays.(activityDayCounter); ok {
		counts, err := counter.ListActivityDayCounts(ctx, profileID, since, loc)
		if counts == nil {
			counts = []ActivityDayCount{}
		}
		return counts, err
	}
	days, err := h.activityDays.ListActivityDays(ctx, profileID, since, loc)
	if err != nil {
		return nil, err
	}
	counts := make([]ActivityDayCount, len(days))
	for i, day := range days {
		counts[i] = ActivityDayCount{Date: day.Format(dayLayout), Count: 1}
	}
	return counts, nil
}

// handleGetLearningStreak serves the one server-owned day streak. Free
// members get it too: it is account state, not a personal layer served back.
// ?tz= names the calendar (the client's IANA zone) and is remembered as the
// learner's zone; without it the remembered zone, else UTC, is used.
func (h *Handler) handleGetLearningStreak(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	setTokenCacheHeaders(w)
	if h.activityDays == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "learning streak unavailable")
		return
	}
	allowance, _, err := h.streakFreezeAllowance(r.Context(), p)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "streak freeze allowance unavailable")
		return
	}
	if _, ok := h.repo.(StreakFreezeStore); !ok {
		allowance = 0
	}
	state, err := h.learningStreak(r.Context(), p.ID, h.learnerZone(r.Context(), p.ID, r), h.clock(), allowance)
	if err != nil {
		h.writeErr(w, r, err, http.StatusServiceUnavailable, "learning streak unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, state)
}

// recordLearnerActivity is recordActivityDay for a resolved viewer; a guest
// has no streak to keep.
func (h *Handler) recordLearnerActivity(ctx context.Context, p *identitykit.Profile, kind ActivityDayKind) {
	if p == nil || p.IsAnonymous {
		return
	}
	h.recordActivityDay(ctx, p.ID, kind)
}

// typeAlongAdvanced reports whether a push moved any item's best progress.
// The client mirrors its whole type-along state, so an unchanged re-push is
// a sync, not a session.
func typeAlongAdvanced(before, after []TypeAlongProgressDTO) bool {
	prior := make(map[string]float64, len(before))
	for _, row := range before {
		prior[row.ItemID] = row.BestProgress
	}
	for _, row := range after {
		if row.BestProgress > prior[row.ItemID] {
			return true
		}
	}
	return false
}
