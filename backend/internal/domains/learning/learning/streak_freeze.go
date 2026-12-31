package learning

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	freeMonthlyStreakFreezes = 1
	paidMonthlyStreakFreezes = 4
	// streakFreezeLookbackDays is how far back a missed day can still be frozen.
	streakFreezeLookbackDays = 14
)

var errStreakFreezeLimit = errors.New("no streak freeze tokens remaining for this month")

// StreakFreezeStore records freezes. A freeze is charged to the month it is
// spent in (see streakFreezeMonth), whichever day it covers, so the allowance
// the summary reports is the one UseStreakFreeze enforces.
type StreakFreezeStore interface {
	ListStreakFreezes(ctx context.Context, profileID string, since time.Time) ([]time.Time, error)
	CountStreakFreezesSpent(ctx context.Context, profileID string, now time.Time, loc *time.Location) (int, error)
	UseStreakFreeze(ctx context.Context, profileID string, freezeDate time.Time, source string, allowance int, now time.Time, loc *time.Location) error
}

func (h *Handler) clock() time.Time {
	if h.now != nil {
		return h.now()
	}
	return time.Now()
}

func (h *Handler) streakFreezeStore(w http.ResponseWriter) (StreakFreezeStore, bool) {
	if s, ok := h.repo.(StreakFreezeStore); ok {
		return s, true
	}
	httputil.WriteErr(w, http.StatusServiceUnavailable, "streak freezes unavailable")
	return nil, false
}

// streakFreezeSummaryResponse is GET and POST /api/learning/streak-freezes.
// Its streak numbers are GET /api/learning/streak's: streakWithFreezes is the
// streak, bestStreakWithFreezes its best; streak is the run without freezes.
type streakFreezeSummaryResponse struct {
	Freezes               []string `json:"freezes"`
	MonthlyAllowance      int      `json:"monthlyAllowance"`
	UsedThisMonth         int      `json:"usedThisMonth"`
	TokensAvailable       int      `json:"tokensAvailable"`
	Streak                int      `json:"streak"`
	StreakWithFreezes     int      `json:"streakWithFreezes"`
	BestStreakWithFreezes int      `json:"bestStreakWithFreezes"`
	// StudiedDates are the active local days a freeze could still name, newest
	// first. Those days need no freeze, so spending one on them is refused.
	StudiedDates []string `json:"studiedDates"`
}

func (h *Handler) freezeSummaryForUser(ctx context.Context, profileID string, allowance int, now time.Time, loc *time.Location) (streakFreezeSummaryResponse, error) {
	state, err := h.learningStreak(ctx, profileID, loc, now, allowance)
	if err != nil {
		return streakFreezeSummaryResponse{}, err
	}
	today := civilDay(now, loc)
	days := make([]time.Time, 0, len(state.Days))
	studied := make([]string, 0, streakFreezeLookbackDays+1)
	for _, d := range state.Days {
		if day, err := time.Parse(dayLayout, d.Date); err == nil {
			days = append(days, day)
			if !day.Before(today.AddDate(0, 0, -streakFreezeLookbackDays)) {
				studied = append(studied, d.Date)
			}
		}
	}
	return streakFreezeSummaryResponse{
		Freezes:               state.Freezes.Dates,
		MonthlyAllowance:      state.Freezes.MonthlyAllowance,
		UsedThisMonth:         state.Freezes.UsedThisMonth,
		TokensAvailable:       state.Freezes.TokensAvailable,
		Streak:                dailyStreak(days, today),
		StreakWithFreezes:     state.Streak,
		BestStreakWithFreezes: state.BestStreak,
		StudiedDates:          studied,
	}, nil
}

// studiedOn reports whether the streak already counts the local date day.
func (h *Handler) studiedOn(ctx context.Context, profileID string, day time.Time, loc *time.Location) (bool, error) {
	counts, err := h.activityDayCounts(ctx, profileID, day, loc)
	if err != nil {
		return false, err
	}
	key := day.Format(dayLayout)
	for _, c := range counts {
		if c.Date == key {
			return true, nil
		}
	}
	return false, nil
}

func (h *Handler) handleListStreakFreezes(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if _, ok := h.streakFreezeStore(w); !ok {
		return
	}
	allowance, _, err := h.streakFreezeAllowance(r.Context(), p)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "streak freeze allowance unavailable")
		return
	}
	summary, err := h.freezeSummaryForUser(r.Context(), p.ID, allowance, h.clock(), h.learnerZone(r.Context(), p.ID, r))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "streak freeze query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, summary)
}

func (h *Handler) handleUseStreakFreeze(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.streakFreezeStore(w)
	if !ok {
		return
	}
	reqLoc, hasReqLoc := requestLocation(r)
	loc := readLearnerZone(r.Context(), h, p.ID, r)
	now := h.clock()
	today := civilDay(now, loc)
	var body struct {
		Date string `json:"date"`
	}
	if r.Body != nil {
		r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
		if !decodeOptional(w, r, &body) {
			return
		}
	}
	target := today.AddDate(0, 0, -1)
	if strings.TrimSpace(body.Date) != "" {
		parsed, err := time.Parse("2006-01-02", strings.TrimSpace(body.Date))
		if err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "date must be YYYY-MM-DD")
			return
		}
		target = utcDay(parsed)
	}
	if target.After(today) || today.Sub(target) > streakFreezeLookbackDays*24*time.Hour {
		httputil.WriteErr(w, http.StatusBadRequest, "freeze date must be within the last 14 days through today")
		return
	}

	allowance, source, err := h.streakFreezeAllowance(r.Context(), p)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "streak freeze allowance unavailable")
		return
	}

	studied, err := h.studiedOn(r.Context(), p.ID, target, loc)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "learning activity unavailable")
		return
	}
	if studied {
		httputil.WriteErr(w, http.StatusConflict, "you already studied on "+target.Format(dayLayout)+", so that day needs no streak freeze")
		return
	}

	// Enforce the monthly quota on fixed UTC rather than caller-supplied ?tz=.
	if err := store.UseStreakFreeze(r.Context(), p.ID, target, source, allowance, now, time.UTC); err != nil {
		if errors.Is(err, errStreakFreezeLimit) {
			httputil.WriteErr(w, http.StatusTooManyRequests, err.Error())
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "failed to record streak freeze")
		return
	}
	if hasReqLoc {
		saveLearnerZone(r.Context(), h, p.ID, reqLoc)
	}
	summary, err := h.freezeSummaryForUser(r.Context(), p.ID, allowance, now, loc)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "streak freeze query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, summary)
}
