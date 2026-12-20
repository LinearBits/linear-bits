package learning

import (
	"context"
	"errors"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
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

// streakFreezeMonth is the calendar month, in the learner's time zone, that a
// freeze spent at now counts against: [from, to).
func streakFreezeMonth(now time.Time, loc *time.Location) (from, to time.Time) {
	l := now.In(loc)
	from = time.Date(l.Year(), l.Month(), 1, 0, 0, 0, 0, loc)
	return from, from.AddDate(0, 1, 0)
}

const countSpentStreakFreezesSQL = `
select count(*)::int from public.learning_streak_freezes
where profile_id = $1 and created_at >= $2 and created_at < $3`

func (r *Repository) CountStreakFreezesSpent(ctx context.Context, profileID string, now time.Time, loc *time.Location) (int, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	from, to := streakFreezeMonth(now, loc)
	var used int
	err = r.db.Pool().QueryRow(ctx, countSpentStreakFreezesSQL, pid, from, to).Scan(&used)
	return used, err
}

func (r *Repository) ListStreakFreezes(ctx context.Context, profileID string, since time.Time) ([]time.Time, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
select freeze_date
from public.learning_streak_freezes
where profile_id = $1 and freeze_date >= $2::date
order by freeze_date desc`, pid, utcDay(since))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]time.Time, 0, 8)
	for rows.Next() {
		var d time.Time
		if err := rows.Scan(&d); err != nil {
			return nil, err
		}
		out = append(out, utcDay(d))
	}
	return out, rows.Err()
}

func (r *Repository) UseStreakFreeze(ctx context.Context, profileID string, freezeDate time.Time, source string, allowance int, now time.Time, loc *time.Location) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `select id from public.profiles where id=$1 for update`, pid); err != nil {
		return err
	}
	day := utcDay(freezeDate)
	var exists bool
	if err := tx.QueryRow(ctx, `select exists(select 1 from public.learning_streak_freezes where profile_id=$1 and freeze_date=$2::date)`, pid, day).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return nil
	}
	from, to := streakFreezeMonth(now, loc)
	var used int
	if err := tx.QueryRow(ctx, countSpentStreakFreezesSQL, pid, from, to).Scan(&used); err != nil {
		return err
	}
	if used >= allowance {
		return errStreakFreezeLimit
	}
	// created_at is the spend time on the same clock as the month window.
	if _, err := tx.Exec(ctx, `insert into public.learning_streak_freezes(profile_id,freeze_date,source,created_at)
values ($1,$2::date,$3,$4) on conflict (profile_id,freeze_date) do nothing`, pid, day, source, now); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// dailyStreakWithFreezes counts consecutive studied days ending at today or
// yesterday while allowing freeze dates to bridge missed calendar days.
func dailyStreakWithFreezes(days []time.Time, freezes []time.Time, today time.Time) int {
	if len(days) == 0 {
		return 0
	}
	studied := make(map[string]bool, len(days))
	for _, d := range days {
		studied[utcDay(d).Format("2006-01-02")] = true
	}
	frozen := make(map[string]bool, len(freezes))
	for _, f := range freezes {
		frozen[utcDay(f).Format("2006-01-02")] = true
	}
	cur := utcDay(today)
	curKey := cur.Format("2006-01-02")
	if !studied[curKey] && !frozen[curKey] {
		cur = cur.AddDate(0, 0, -1)
		curKey = cur.Format("2006-01-02")
		if !studied[curKey] && !frozen[curKey] {
			return 0
		}
	}
	activeCount := 0
	// Every step back needs a studied or frozen day, so the walk ends within
	// their count. A fixed 366 cut a 400-day streak (dailyStreakScan) below
	// the same streak counted without freezes.
	for i := 0; i <= len(studied)+len(frozen); i++ {
		key := cur.Format("2006-01-02")
		if !studied[key] && !frozen[key] {
			break
		}
		if studied[key] {
			activeCount++
		}
		cur = cur.AddDate(0, 0, -1)
	}
	return activeCount
}

func bestDailyStreakWithFreezes(days []time.Time, freezes []time.Time) int {
	if len(days) == 0 {
		return 0
	}
	studied := make(map[string]bool, len(days))
	allMap := make(map[string]time.Time, len(days)+len(freezes))
	for _, d := range days {
		u := utcDay(d)
		k := u.Format("2006-01-02")
		studied[k] = true
		allMap[k] = u
	}
	for _, f := range freezes {
		u := utcDay(f)
		k := u.Format("2006-01-02")
		allMap[k] = u
	}
	all := make([]time.Time, 0, len(allMap))
	for _, u := range allMap {
		all = append(all, u)
	}
	sort.Slice(all, func(i, j int) bool { return all[i].Before(all[j]) })

	best, curRun := 0, 0
	var prev time.Time
	for _, d := range all {
		if !prev.IsZero() && int(d.Sub(prev).Hours()/24) == 1 {
			if studied[d.Format("2006-01-02")] {
				curRun++
			}
		} else {
			curRun = 0
			if studied[d.Format("2006-01-02")] {
				curRun = 1
			}
		}
		if curRun > best {
			best = curRun
		}
		prev = d
	}
	return best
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
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "streak freeze allowance unavailable")
		return
	}
	summary, err := h.freezeSummaryForUser(r.Context(), p.ID, allowance, h.clock(), h.learnerZone(r.Context(), p.ID, r))
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "streak freeze query failed")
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
	loc := h.learnerZone(r.Context(), p.ID, r)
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
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "streak freeze allowance unavailable")
		return
	}

	studied, err := h.studiedOn(r.Context(), p.ID, target, loc)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "learning activity unavailable")
		return
	}
	if studied {
		httputil.WriteErr(w, http.StatusConflict, "you already studied on "+target.Format(dayLayout)+", so that day needs no streak freeze")
		return
	}

	if err := store.UseStreakFreeze(r.Context(), p.ID, target, source, allowance, now, loc); err != nil {
		if errors.Is(err, errStreakFreezeLimit) {
			httputil.WriteErr(w, http.StatusTooManyRequests, err.Error())
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to record streak freeze")
		return
	}
	summary, err := h.freezeSummaryForUser(r.Context(), p.ID, allowance, now, loc)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "streak freeze query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, summary)
}
