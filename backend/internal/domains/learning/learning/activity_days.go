package learning

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// Activity days (migration 281, widened by 20261215055805): the one record of
// which days a signed-in learner — Free included — did learning work, and of
// what kind. The server writes it inside every learning write it accepts (a
// lesson read, a graded checkpoint or review, a verified run, a recall, a
// practice attempt, type-along, memory-room study, the daily challenge, and
// the onboarding-room ping), never from a client-reported day, so it is the
// one source of the day streak (learning_streak.go), the heatmap, and the
// certificate day-streak evidence (RewardEvidence). It is read only in
// aggregate: the streak and its day set, the admin acquisition card, the daily
// report, and the lifecycle mail that keys off a quiet spell.

// ActivityDayKind names what happened on a day.
type ActivityDayKind string

const (
	ActivityOnboardingRoom ActivityDayKind = "onboarding_room"
	ActivityRecall         ActivityDayKind = "recall"
	ActivityRun            ActivityDayKind = "run"
	ActivityLessonRead     ActivityDayKind = "lesson_read"
	ActivityCheckpoint     ActivityDayKind = "checkpoint"
	ActivityReview         ActivityDayKind = "review"
	ActivityAttempt        ActivityDayKind = "attempt"
	ActivityTypeAlong      ActivityDayKind = "typealong"
	ActivityMemoryRoom     ActivityDayKind = "memory_room"
	ActivityDaily          ActivityDayKind = "daily"
)

// parseActivityDayKind reads the kinds a client may ping. Every other kind is
// recorded by the server write that proves it happened.
func parseActivityDayKind(raw string) (ActivityDayKind, bool) {
	switch ActivityDayKind(strings.TrimSpace(raw)) {
	case ActivityOnboardingRoom:
		return ActivityOnboardingRoom, true
	case ActivityRecall:
		return ActivityRecall, true
	case ActivityRun:
		return ActivityRun, true
	}
	return "", false
}

// ActivityDayStore persists activity days. The repository implements it; the
// handler holds it behind this seam so hermetic tests can stand in a memory.
type ActivityDayStore interface {
	// RecordActivityDay upserts (profile, day-of-at, kind), bumping the count.
	RecordActivityDay(ctx context.Context, profileID string, kind ActivityDayKind, at time.Time) error
	// ListActivityDays returns the distinct calendar days in loc with any
	// activity on or after the date `since`, newest first, each as midnight UTC
	// of that date (civilDay).
	ListActivityDays(ctx context.Context, profileID string, since time.Time, loc *time.Location) ([]time.Time, error)
}

// SetActivityDayStore wires the store; nil disables recording and the routes
// answer 503.
func (h *Handler) SetActivityDayStore(s ActivityDayStore) {
	h.activityDays = s
}

// recordActivityDay is best-effort: a failed activity write must never fail
// the learning write it rides on. Call it only after that write succeeded.
func (h *Handler) recordActivityDay(ctx context.Context, profileID string, kind ActivityDayKind) {
	h.recordActivityDayAt(ctx, profileID, kind, h.clock())
}

func (h *Handler) recordActivityDayAt(ctx context.Context, profileID string, kind ActivityDayKind, at time.Time) {
	if h.activityDays == nil || strings.TrimSpace(profileID) == "" {
		return
	}
	if err := h.activityDays.RecordActivityDay(ctx, profileID, kind, at); err != nil {
		slog.WarnContext(ctx, "learning: activity day not recorded", "kind", kind, "error", err)
	}
}

const activityDayTimeout = 5 * time.Second

// recordActivityDayLater is recordActivityDay after the response, for a route
// whose own answer waits on nothing it writes.
func (h *Handler) recordActivityDayLater(ctx context.Context, profileID string, kind ActivityDayKind) {
	if h.activityDays == nil {
		return
	}
	at := h.clock()
	safe.GoWG(context.WithoutCancel(ctx), &h.notifications, "learning.activity_day", func(ctx context.Context) {
		ctx, cancel := context.WithTimeout(ctx, activityDayTimeout)
		defer cancel()
		h.recordActivityDayAt(ctx, profileID, kind, at)
	})
}

func (r *Repository) RecordActivityDay(ctx context.Context, profileID string, kind ActivityDayKind, at time.Time) error {
	day := utcDay(at)
	_, err := r.db.Pool().Exec(ctx, `
insert into public.learning_activity_days (profile_id, day, kind, first_at, last_at, count)
values ($1::uuid, $2::date, $3, $4, $4, 1)
on conflict (profile_id, day, kind) do update
  set count = public.learning_activity_days.count + 1,
      first_at = least(public.learning_activity_days.first_at, excluded.first_at),
      last_at = greatest(public.learning_activity_days.last_at, excluded.last_at)`,
		profileID, day, string(kind), at.UTC())
	return err
}

func (r *Repository) ListActivityDays(
	ctx context.Context, profileID string, since time.Time, loc *time.Location,
) ([]time.Time, error) {
	spans, err := r.activitySpans(ctx, profileID, since)
	if err != nil {
		return nil, err
	}
	return localActivityDays(spanStamps(spans), since, loc), nil
}

func spanStamps(spans []activitySpan) []time.Time {
	stamps := make([]time.Time, 0, 2*len(spans))
	for _, span := range spans {
		stamps = append(stamps, span.first, span.last)
	}
	return stamps
}

// ListActivityDayCounts is ListActivityDays with each local day's event count,
// for the heatmap. Newest first.
func (r *Repository) ListActivityDayCounts(
	ctx context.Context, profileID string, since time.Time, loc *time.Location,
) ([]ActivityDayCount, error) {
	spans, err := r.activitySpans(ctx, profileID, since)
	if err != nil {
		return nil, err
	}
	return localActivityDayCounts(spans, since, loc), nil
}

// activitySpan is one learning_activity_days row: the first and last event of
// one kind on one UTC day, and how many there were.
type activitySpan struct {
	first, last time.Time
	count       int
}

func (r *Repository) activitySpans(ctx context.Context, profileID string, since time.Time) ([]activitySpan, error) {
	// A local date can sit in the UTC day before it, hence the extra day.
	rows, err := r.reader().Query(ctx, `
select first_at, coalesce(last_at, first_at), count
from public.learning_activity_days
where profile_id = $1::uuid and day >= $2::date`, profileID, utcDay(since).AddDate(0, 0, -1))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var spans []activitySpan
	for rows.Next() {
		var span activitySpan
		if err := rows.Scan(&span.first, &span.last, &span.count); err != nil {
			return nil, err
		}
		spans = append(spans, span)
	}
	return spans, rows.Err()
}

// localActivityDays turns the first and last event of each UTC activity row
// into the learner's calendar days. A UTC day overlaps at most two local dates
// and both ends of its span are real events, so the two stamps name exactly the
// local dates that saw activity. Newest first, on or after the date `since`.
func localActivityDays(stamps []time.Time, since time.Time, loc *time.Location) []time.Time {
	if loc == nil {
		loc = time.UTC
	}
	floor := utcDay(since)
	seen := make(map[time.Time]struct{}, len(stamps))
	days := make([]time.Time, 0, len(stamps))
	for _, at := range stamps {
		day := civilDay(at, loc)
		if day.Before(floor) {
			continue
		}
		if _, dup := seen[day]; dup {
			continue
		}
		seen[day] = struct{}{}
		days = append(days, day)
	}
	sort.Slice(days, func(i, j int) bool { return days[i].After(days[j]) })
	return days
}

// localActivityDayCounts places each row's events on the learner's calendar.
// A row whose first and last event share a local date puts its whole count
// there; a row split across two dates gives the earlier one event (its first)
// and the later the rest, so both dates show and the total is kept.
func localActivityDayCounts(spans []activitySpan, since time.Time, loc *time.Location) []ActivityDayCount {
	if loc == nil {
		loc = time.UTC
	}
	floor := utcDay(since)
	byDay := make(map[time.Time]int, len(spans))
	add := func(day time.Time, n int) {
		if n <= 0 || day.Before(floor) {
			return
		}
		byDay[day] += n
	}
	for _, span := range spans {
		n := max(span.count, 1)
		first, last := civilDay(span.first, loc), civilDay(span.last, loc)
		if first.Equal(last) {
			add(first, n)
			continue
		}
		add(first, 1)
		add(last, max(n-1, 1))
	}
	days := make([]time.Time, 0, len(byDay))
	for day := range byDay {
		days = append(days, day)
	}
	sort.Slice(days, func(i, j int) bool { return days[i].After(days[j]) })
	out := make([]ActivityDayCount, len(days))
	for i, day := range days {
		out[i] = ActivityDayCount{Date: day.Format(dayLayout), Count: min(byDay[day], maxActivityDayCount)}
	}
	return out
}

// requestLocation reads the IANA zone the client sent as ?tz=. ok is false
// when the request named none or one this server does not know.
func requestLocation(r *http.Request) (*time.Location, bool) {
	return parseLearnerZone(r.URL.Query().Get("tz"))
}

func parseLearnerZone(raw string) (*time.Location, bool) {
	name := strings.TrimSpace(raw)
	if name == "" || name == "Local" || len(name) > 64 {
		return nil, false
	}
	loc, err := notificationemail.LoadLocation(name)
	if err != nil {
		return nil, false
	}
	return loc, true
}

// learnerLocation is the request's ?tz= zone, or UTC.
func learnerLocation(r *http.Request) *time.Location {
	if loc, ok := requestLocation(r); ok {
		return loc
	}
	return time.UTC
}

func (h *Handler) registerActivityDayRoutes(mux httproute.Router) {
	free := httproute.With(mux, httproute.Free())
	// Deliberately under /api/learning/activity/…, not /api/activity: the
	// latter is the Pro-only activity FEED, which declares personalization.
	// These two are telemetry about the account, not data served back to it.
	free.HandleFunc("POST /api/learning/activity/ping", h.learnGated(h.handleActivityPing))
	free.HandleFunc("GET /api/learning/activity/summary", h.learnGated(h.handleActivitySummary))
	// The one day streak every surface shows; see learning_streak.go.
	free.HandleFunc("GET /api/learning/streak", h.learnGated(h.handleGetLearningStreak))
}

const maxActivityPingBytes = 1 << 10

// handleActivityPing records that the signed-in learner did `kind` today.
// Idempotent in effect: a second ping on the same day bumps a count nobody
// reads per item. 204 on success; a guest gets 401.
func (h *Handler) handleActivityPing(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	if h.activityDays == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "activity telemetry unavailable")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxActivityPingBytes)
	var req struct {
		Kind string `json:"kind"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	kind, known := parseActivityDayKind(req.Kind)
	if !known || kind == ActivityRun {
		// A run is recorded by the run-token mint, which is the only proof one
		// happened; a client-claimed run would let anyone inflate activation.
		httputil.WriteErr(w, http.StatusBadRequest, `kind must be "onboarding_room" or "recall"`)
		return
	}
	if err := h.activityDays.RecordActivityDay(r.Context(), p.ID, kind, time.Now()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "activity telemetry unavailable")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// activitySummaryResponse is GET /api/learning/activity/summary: the streak
// from GET /api/learning/streak without the day set, for older clients.
type activitySummaryResponse struct {
	Streak        int    `json:"streak"`
	BestStreak    int    `json:"best_streak"`
	ActiveDays30  int    `json:"active_days30"`
	LastActiveDay string `json:"last_active_day,omitempty"`
}

// handleActivitySummary is the learner-facing aggregate: the one server
// streak (freezes applied, the learner's calendar) and nothing per item. Free
// members get it too — it is account state, not a personal layer served back.
// New clients read GET /api/learning/streak, which adds the day set.
func (h *Handler) handleActivitySummary(w http.ResponseWriter, r *http.Request) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	setTokenCacheHeaders(w)
	if h.activityDays == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "activity telemetry unavailable")
		return
	}
	state, err := h.learningStreak(r.Context(), p.ID, h.learnerZone(r.Context(), p.ID, r), h.clock(), 0)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "activity telemetry unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, activitySummaryResponse{
		Streak: state.Streak, BestStreak: state.BestStreak,
		ActiveDays30: state.ActiveDays30, LastActiveDay: state.LastActiveDay,
	})
}

// activeDaysWithin counts distinct days in the last `window` days, today included.
// days must be sorted newest first (descending).
func activeDaysWithin(days []time.Time, now time.Time, window int) int {
	if window <= 0 {
		return 0
	}
	today := utcDay(now)
	cutoff := today.AddDate(0, 0, -(window - 1))
	n := 0
	var lastDay time.Time
	for _, day := range days {
		d := utcDay(day)
		if d.Before(cutoff) {
			break
		}
		if d.After(today) {
			continue
		}
		if lastDay.IsZero() || !d.Equal(lastDay) {
			n++
			lastDay = d
		}
	}
	return n
}
