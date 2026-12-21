package learning

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// memoryActivityDays stands in for the Postgres table: one row per
// (profile, UTC day, kind) with a count and its first and last event.
type memoryActivityDays struct {
	mu    sync.Mutex
	rows  map[string]int
	spans map[string][2]time.Time
}

func newMemoryActivityDays() *memoryActivityDays {
	return &memoryActivityDays{rows: map[string]int{}, spans: map[string][2]time.Time{}}
}

func (m *memoryActivityDays) key(profileID string, kind ActivityDayKind, at time.Time) string {
	return profileID + "|" + utcDay(at).Format("2006-01-02") + "|" + string(kind)
}

func (m *memoryActivityDays) RecordActivityDay(_ context.Context, profileID string, kind ActivityDayKind, at time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	k := m.key(profileID, kind, at)
	m.rows[k]++
	span, ok := m.spans[k]
	if !ok {
		span = [2]time.Time{at, at}
	} else if at.Before(span[0]) {
		span[0] = at
	} else if at.After(span[1]) {
		span[1] = at
	}
	m.spans[k] = span
	return nil
}

func (m *memoryActivityDays) ListActivityDays(
	_ context.Context, profileID string, since time.Time, loc *time.Location,
) ([]time.Time, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var stamps []time.Time
	for k, span := range m.spans {
		if strings.Split(k, "|")[0] != profileID {
			continue
		}
		stamps = append(stamps, span[0], span[1])
	}
	return localActivityDays(stamps, since, loc), nil
}

func activityMux(auth memoryRoomBookAuth, store ActivityDayStore) (http.Handler, *Handler) {
	h := NewHandler(nil, auth)
	h.SetActivityDayStore(store)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux, h
}

func pingActivity(mux http.Handler, kind string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/activity/ping",
		strings.NewReader(`{"kind":"`+kind+`"}`)))
	return rec
}

func TestActivityPingRecordsOnceADayPerKindAndRefusesGuests(t *testing.T) {
	store := newMemoryActivityDays()
	mux, _ := activityMux(freeAuth(), store)

	if rec := pingActivity(activityMuxOnly(guestAuth(), store), "recall"); rec.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d body=%s", rec.Code, rec.Body.String())
	}
	for _, kind := range []string{"onboarding_room", "recall", "recall"} {
		if rec := pingActivity(mux, kind); rec.Code != http.StatusNoContent {
			t.Fatalf("%s status=%d body=%s", kind, rec.Code, rec.Body.String())
		}
	}
	if len(store.rows) != 2 {
		t.Fatalf("expected one row per kind, got %v", store.rows)
	}
	for k, n := range store.rows {
		if strings.HasSuffix(k, "|recall") && n != 2 {
			t.Fatalf("second recall ping did not bump the count: %v", store.rows)
		}
	}
}

func activityMuxOnly(auth memoryRoomBookAuth, store ActivityDayStore) http.Handler {
	mux, _ := activityMux(auth, store)
	return mux
}

// A run is proved by the run-token mint, never claimed by the client.
func TestActivityPingRefusesAClientClaimedRun(t *testing.T) {
	store := newMemoryActivityDays()
	mux, _ := activityMux(freeAuth(), store)
	for _, kind := range []string{"run", "", "anything"} {
		if rec := pingActivity(mux, kind); rec.Code != http.StatusBadRequest {
			t.Fatalf("kind %q status=%d", kind, rec.Code)
		}
	}
	if len(store.rows) != 0 {
		t.Fatalf("a refused ping was recorded: %v", store.rows)
	}
}

func TestRunTokenMintRecordsARunDayForFreeAndPro(t *testing.T) {
	for _, auth := range []memoryRoomBookAuth{freeAuth(), proAuth()} {
		store := newMemoryActivityDays()
		h := NewHandler(nil, auth)
		h.SetEntitlementEngine(quotaTestEngine(3))
		h.SetRunQuotaMeter(newMemoryRunQuotaMeter())
		h.SetActivityDayStore(store)
		h.ConfigureRunnerSessionSecret("test-secret-0123456789")
		mux := http.NewServeMux()
		h.Register(mux)

		if rec := postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718"); rec.Code != http.StatusOK {
			t.Fatalf("%s mint status=%d body=%s", auth.profile.PlanID, rec.Code, rec.Body.String())
		}
		h.WaitNotifications()
		if len(store.rows) != 1 {
			t.Fatalf("%s: expected one run day, got %v", auth.profile.PlanID, store.rows)
		}
		for k := range store.rows {
			if !strings.HasSuffix(k, "|run") {
				t.Fatalf("%s: wrong kind recorded: %v", auth.profile.PlanID, store.rows)
			}
		}
	}
}

func TestRunTokenRefusalRecordsNoActivity(t *testing.T) {
	store := newMemoryActivityDays()
	h := NewHandler(nil, freeAuth())
	h.SetEntitlementEngine(quotaTestEngine(0))
	h.SetRunQuotaMeter(newMemoryRunQuotaMeter())
	h.SetActivityDayStore(store)
	h.ConfigureRunnerSessionSecret("test-secret-0123456789")
	mux := http.NewServeMux()
	h.Register(mux)
	if rec := postQuotaRunToken(mux, "run", "a1b2c3d4e5f60718"); rec.Code != http.StatusPaymentRequired {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	h.WaitNotifications()
	if len(store.rows) != 0 {
		t.Fatalf("a refused run was recorded as activity: %v", store.rows)
	}
}

func TestActivitySummaryReportsStreakFromDistinctDays(t *testing.T) {
	store := newMemoryActivityDays()
	mux, _ := activityMux(freeAuth(), store)
	now := time.Now().UTC()
	ctx := context.Background()
	for _, daysAgo := range []int{0, 1, 2, 5} {
		_ = store.RecordActivityDay(ctx, freeAuth().profile.ID, ActivityRecall, now.AddDate(0, 0, -daysAgo))
	}
	_ = store.RecordActivityDay(ctx, freeAuth().profile.ID, ActivityRun, now)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/activity/summary", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["streak"] != float64(3) || body["best_streak"] != float64(3) || body["active_days30"] != float64(4) {
		t.Fatalf("summary = %v", body)
	}
	if body["last_active_day"] != utcDay(now).Format("2006-01-02") {
		t.Fatalf("last_active_day = %v", body["last_active_day"])
	}
	if _, leaked := body["days"]; leaked {
		t.Fatalf("summary served per-day rows: %v", body)
	}

	guest := httptest.NewRecorder()
	activityMuxOnly(guestAuth(), store).ServeHTTP(guest, httptest.NewRequest(http.MethodGet, "/api/learning/activity/summary", nil))
	if guest.Code != http.StatusUnauthorized {
		t.Fatalf("guest summary status=%d", guest.Code)
	}
}

// An evening learner seven hours west of UTC practised on three consecutive
// local days. On UTC days the first evening and the next morning shared one
// row and the streak broke; counted in the zone the client sends it is 3.
func TestActivitySummaryCountsTheLearnersLocalDays(t *testing.T) {
	store := newMemoryActivityDays()
	mux, _ := activityMux(freeAuth(), store)
	loc, err := time.LoadLocation("Etc/GMT+7")
	if err != nil {
		t.Fatal(err)
	}
	today := civilDay(time.Now(), loc)
	at := func(daysAgo, hour int) time.Time {
		d := today.AddDate(0, 0, -daysAgo)
		return time.Date(d.Year(), d.Month(), d.Day(), hour, 0, 0, 0, loc)
	}
	ctx := context.Background()
	for _, stamp := range []time.Time{at(3, 20), at(2, 18), at(1, 9)} {
		_ = store.RecordActivityDay(ctx, freeAuth().profile.ID, ActivityRecall, stamp)
	}

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/activity/summary?tz=Etc%2FGMT%2B7", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["streak"] != float64(3) || body["best_streak"] != float64(3) || body["active_days30"] != float64(3) {
		t.Fatalf("summary = %v, want a 3-day local streak", body)
	}
	if body["last_active_day"] != today.AddDate(0, 0, -1).Format("2006-01-02") {
		t.Fatalf("last_active_day = %v", body["last_active_day"])
	}

	bogus := httptest.NewRecorder()
	mux.ServeHTTP(bogus, httptest.NewRequest(http.MethodGet, "/api/learning/activity/summary?tz=Mars%2FOlympus", nil))
	if bogus.Code != http.StatusOK {
		t.Fatalf("an unknown zone must fall back to UTC, status=%d", bogus.Code)
	}
}

func TestActiveDaysWithin(t *testing.T) {
	now := time.Date(2026, 10, 15, 12, 0, 0, 0, time.UTC)
	days := []time.Time{
		now.AddDate(0, 0, 1), // future date should be ignored
		now,
		now, // duplicate on same day
		now.AddDate(0, 0, -29),
		now.AddDate(0, 0, -29), // duplicate on same day
		now.AddDate(0, 0, -30),
		now.AddDate(0, 0, -60),
	}
	if got := activeDaysWithin(days, now, 30); got != 2 {
		t.Fatalf("activeDaysWithin = %d, want 2 (today and 29 days ago)", got)
	}
	if got := activeDaysWithin(days, now, 0); got != 0 {
		t.Fatalf("activeDaysWithin with window 0 = %d, want 0", got)
	}
	if got := activeDaysWithin(days, now, -5); got != 0 {
		t.Fatalf("activeDaysWithin with negative window = %d, want 0", got)
	}
}

func TestClamp01(t *testing.T) {
	if got := clamp01(math.NaN()); got != 0 {
		t.Fatalf("clamp01(NaN) = %v, want 0", got)
	}
	if got := clamp01(-0.5); got != 0 {
		t.Fatalf("clamp01(-0.5) = %v, want 0", got)
	}
	if got := clamp01(1.5); got != 1 {
		t.Fatalf("clamp01(1.5) = %v, want 1", got)
	}
	if got := clamp01(0.75); got != 0.75 {
		t.Fatalf("clamp01(0.75) = %v, want 0.75", got)
	}
}

// A streak longer than the old 90-day scan kept growing past day 91 instead of
// freezing there, and the best run with it.
func TestActivitySummaryCountsAStreakLongerThanNinetyDays(t *testing.T) {
	store := newMemoryActivityDays()
	mux, _ := activityMux(freeAuth(), store)
	now := time.Now().UTC()
	ctx := context.Background()
	for daysAgo := 0; daysAgo < 120; daysAgo++ {
		_ = store.RecordActivityDay(ctx, freeAuth().profile.ID, ActivityRecall, now.AddDate(0, 0, -daysAgo))
	}

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/activity/summary", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["streak"] != float64(120) || body["best_streak"] != float64(120) || body["active_days30"] != float64(30) {
		t.Fatalf("summary = %v, want a 120-day streak", body)
	}
}
