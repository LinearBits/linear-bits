package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// zonedActivityDays is memoryActivityDays plus the learner-zone memory the
// Postgres repository keeps.
type zonedActivityDays struct {
	*memoryActivityDays
	mu    sync.Mutex
	zones map[string]string
}

func newZonedActivityDays() *zonedActivityDays {
	return &zonedActivityDays{memoryActivityDays: newMemoryActivityDays(), zones: map[string]string{}}
}

func (z *zonedActivityDays) ActivityTimeZone(_ context.Context, profileID string) (string, error) {
	z.mu.Lock()
	defer z.mu.Unlock()
	return z.zones[profileID], nil
}

func (z *zonedActivityDays) SaveActivityTimeZone(_ context.Context, profileID, zone string) error {
	z.mu.Lock()
	defer z.mu.Unlock()
	z.zones[profileID] = zone
	return nil
}

func (z *zonedActivityDays) ListActivityDayCounts(
	_ context.Context, profileID string, since time.Time, loc *time.Location,
) ([]ActivityDayCount, error) {
	m := z.memoryActivityDays
	m.mu.Lock()
	defer m.mu.Unlock()
	var spans []activitySpan
	for k, span := range m.spans {
		if strings.Split(k, "|")[0] == profileID {
			spans = append(spans, activitySpan{first: span[0], last: span[1], count: m.rows[k]})
		}
	}
	return localActivityDayCounts(spans, since, loc), nil
}

func getStreak(t *testing.T, mux http.Handler, query string) LearningStreakResponse {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/learning/streak"+query, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "private, no-store" {
		t.Fatalf("Cache-Control = %q", got)
	}
	var body LearningStreakResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body
}

// The one streak: server-recorded days on the learner's calendar, a frozen
// day bridging the gap without counting, the day set for the heatmap and the
// freeze allowance, in one response every surface reads.
func TestLearningStreakAppliesFreezesAndServesTheDaySet(t *testing.T) {
	days := newZonedActivityDays()
	store := &commercialLearningFakeStore{}
	h := NewHandler(store, freeAuth())
	h.activityDays = days
	now := time.Date(2026, time.December, 15, 15, 0, 0, 0, time.UTC)
	h.now = func() time.Time { return now }
	mux := http.NewServeMux()
	h.Register(mux)
	ctx := context.Background()
	id := freeAuth().profile.ID
	for _, daysAgo := range []int{0, 1, 3, 4} {
		_ = days.RecordActivityDay(ctx, id, ActivityLessonRead, now.AddDate(0, 0, -daysAgo))
	}
	_ = days.RecordActivityDay(ctx, id, ActivityAttempt, now)
	store.freezes = []time.Time{utcDay(now.AddDate(0, 0, -2))}
	store.spentAt = []time.Time{now}

	body := getStreak(t, mux, "")
	if body.Streak != 4 || body.BestStreak != 4 || !body.ActiveToday || body.ActiveDays30 != 4 {
		t.Fatalf("streak = %+v, want 4 with the frozen day bridging", body)
	}
	if body.TimeZone != "UTC" || body.Today != "2026-12-15" || body.LastActiveDay != "2026-12-15" {
		t.Fatalf("calendar = %+v", body)
	}
	wantDays := []ActivityDayCount{
		{Date: "2026-12-15", Count: 2}, {Date: "2026-12-14", Count: 1},
		{Date: "2026-12-12", Count: 1}, {Date: "2026-12-11", Count: 1},
	}
	if !slices.Equal(body.Days, wantDays) {
		t.Fatalf("days = %+v, want %+v", body.Days, wantDays)
	}
	if !slices.Equal(body.Freezes.Dates, []string{"2026-12-13"}) || body.Freezes.UsedThisMonth != 1 {
		t.Fatalf("freezes = %+v", body.Freezes)
	}

	freezes := httptest.NewRecorder()
	mux.ServeHTTP(freezes, httptest.NewRequest(http.MethodGet, "/api/learning/streak-freezes", nil))
	var freezeBody streakFreezeSummaryResponse
	if err := json.Unmarshal(freezes.Body.Bytes(), &freezeBody); err != nil || freezeBody.StreakWithFreezes != 4 {
		t.Fatalf("streak-freezes disagrees with the streak: %s", freezes.Body.String())
	}

	guest := httptest.NewRecorder()
	activityMuxOnly(guestAuth(), days).ServeHTTP(guest, httptest.NewRequest(http.MethodGet, "/api/learning/streak", nil))
	if guest.Code != http.StatusUnauthorized {
		t.Fatalf("guest status=%d", guest.Code)
	}
}

func TestStreakFromUnorderedDates(t *testing.T) {
	t.Parallel()
	day := func(n int) time.Time { return time.Date(2026, time.December, n, 12, 0, 0, 0, time.UTC) }
	days := []time.Time{day(6), day(14), day(2), day(4), day(10), day(2), day(18)}
	freezes := []time.Time{day(3), day(5), day(6), day(9), day(11), day(4)}
	for _, tc := range []struct {
		name string
		date int
		want int
	}{
		{name: "freeze in a longer run", date: 3, want: 1},
		{name: "studied and frozen on same day", date: 6, want: 3},
		{name: "yesterday grace", date: 7, want: 3},
		{name: "uncovered gap", date: 8, want: 0},
		{name: "freeze before first study", date: 9, want: 0},
		{name: "freeze after last study", date: 11, want: 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			current, best := streakFromDays(days, freezes, day(tc.date))
			if current != tc.want || best != 3 {
				t.Fatalf("current=%d, best=%d, want %d and 3", current, best, tc.want)
			}
		})
	}
}

// The zone a client sends is remembered, so a caller that sends none (mobile
// without ?tz, certificate evidence) counts the same local days.
func TestLearningStreakRemembersTheLearnersZone(t *testing.T) {
	days := newZonedActivityDays()
	mux, h := activityMux(freeAuth(), days)
	loc, err := time.LoadLocation("Etc/GMT+7")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, time.December, 15, 3, 0, 0, 0, time.UTC) // 20:00 on the 14th, local
	h.now = func() time.Time { return now }
	ctx := context.Background()
	id := freeAuth().profile.ID
	for _, at := range []time.Time{
		time.Date(2026, time.December, 13, 20, 0, 0, 0, loc),
		time.Date(2026, time.December, 14, 9, 0, 0, 0, loc),
		time.Date(2026, time.December, 14, 20, 0, 0, 0, loc),
	} {
		_ = days.RecordActivityDay(ctx, id, ActivityReview, at)
	}

	local := getStreak(t, mux, "?tz=Etc%2FGMT%2B7")
	if local.Streak != 2 || local.Today != "2026-12-14" || local.TimeZone != "Etc/GMT+7" {
		t.Fatalf("local streak = %+v", local)
	}
	if days.zones[id] != "Etc/GMT+7" {
		t.Fatalf("zone not remembered: %v", days.zones)
	}
	remembered := getStreak(t, mux, "")
	if remembered.Streak != local.Streak || remembered.TimeZone != "Etc/GMT+7" {
		t.Fatalf("a request without tz = %+v, want the remembered zone", remembered)
	}
	bogus := getStreak(t, mux, "?tz=Mars%2FOlympus")
	if bogus.TimeZone != "Etc/GMT+7" {
		t.Fatalf("an unknown zone replaced the remembered one: %+v", bogus)
	}
}

func TestLocalActivityDayCountsSplitsARowAcrossTwoLocalDates(t *testing.T) {
	loc := time.FixedZone("UTC-7", -7*60*60)
	spans := []activitySpan{
		{first: time.Date(2026, 11, 22, 1, 0, 0, 0, time.UTC), last: time.Date(2026, 11, 22, 20, 0, 0, 0, time.UTC), count: 5},
		{first: time.Date(2026, 11, 23, 9, 0, 0, 0, time.UTC), last: time.Date(2026, 11, 23, 9, 0, 0, 0, time.UTC), count: 2},
	}
	got := localActivityDayCounts(spans, time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC), loc)
	want := []ActivityDayCount{{Date: "2026-11-23", Count: 2}, {Date: "2026-11-22", Count: 4}, {Date: "2026-11-21", Count: 1}}
	if !slices.Equal(got, want) {
		t.Fatalf("counts = %+v, want %+v", got, want)
	}
}

func TestParseLearnerZone(t *testing.T) {
	for _, raw := range []string{"", "Local", "Mars/Olympus", strings.Repeat("a", 65)} {
		if _, ok := parseLearnerZone(raw); ok {
			t.Fatalf("%q parsed", raw)
		}
	}
	if loc, ok := parseLearnerZone(" Europe/Berlin "); !ok || loc.String() != "Europe/Berlin" {
		t.Fatalf("Europe/Berlin = %v %v", loc, ok)
	}
}

func TestTypeAlongAdvancedIgnoresAnUnchangedRepush(t *testing.T) {
	before := []TypeAlongProgressDTO{{ItemID: "a", BestProgress: 0.5}}
	if typeAlongAdvanced(before, []TypeAlongProgressDTO{{ItemID: "a", BestProgress: 0.5}}) {
		t.Fatal("an unchanged re-push counted as a session")
	}
	if !typeAlongAdvanced(before, []TypeAlongProgressDTO{{ItemID: "a", BestProgress: 0.6}}) ||
		!typeAlongAdvanced(before, []TypeAlongProgressDTO{{ItemID: "b", BestProgress: 0.1}}) {
		t.Fatal("progress did not count")
	}
}

// readsInsertStore reports a read as inserted only the first time it is seen,
// like UpsertLessonRead's (xmax = 0).
type readsInsertStore struct {
	*tombstoneSyncStore
	seen    map[string]bool
	courses map[string]string
}

func (s *readsInsertStore) UpsertReadsReportingInserted(
	ctx context.Context, owner string, reads []LessonReadDTO,
) ([]LessonReadDTO, []insertedLessonRead, error) {
	merged, err := s.UpsertReads(ctx, owner, reads)
	var inserted []insertedLessonRead
	for _, r := range reads {
		if !s.seen[r.ItemID] {
			s.seen[r.ItemID] = true
			inserted = append(inserted, insertedLessonRead{ItemID: r.ItemID, CourseID: s.courses[r.ItemID]})
		}
	}
	return merged, inserted, err
}

// B4/B5: the client mirrors its whole read set, so only a read stored for the
// first time is a LessonCompleted, and the event names the lesson's course
// (canonical) so the ERP training sync can act on it. Only that read counts
// as the day's lesson_read activity.
func TestPutReadsAnnouncesOnlyInsertedReadsWithTheirCourse(t *testing.T) {
	store := &readsInsertStore{tombstoneSyncStore: newTombstoneSyncStore(), seen: map[string]bool{},
		courses: map[string]string{"arrays-intro": "arrays", "hash-intro": ""}}
	h := tombstoneHandler(store)
	days := newMemoryActivityDays()
	h.activityDays = days
	bus := domainevents.New(domainevents.Options{})
	t.Cleanup(func() { bus.Close(time.Second) })
	h.events = bus
	var mu sync.Mutex
	var got []domainevents.LessonCompletedPayload
	domainevents.Subscribe(bus, domainevents.LessonCompleted, "test-sub", func(_ context.Context, e domainevents.Event[domainevents.LessonCompletedPayload]) {
		mu.Lock()
		defer mu.Unlock()
		got = append(got, e.Payload)
	})
	body := `{"reads":[{"itemId":"arrays-intro","readAt":"2026-12-01T10:00:00Z"}]}`
	for range 2 {
		if rec := serveSync(h, http.MethodPut, "/api/reads", body, (*Handler).handlePutReads); rec.Code != http.StatusOK {
			t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
		}
	}
	bus.Wait()
	mu.Lock()
	if len(got) != 1 || got[0].LessonID != "arrays-intro" || got[0].CourseID != "arrays" {
		t.Fatalf("events = %+v, want one LessonCompleted for arrays-intro in arrays", got)
	}
	mu.Unlock()
	if len(days.rows) != 1 {
		t.Fatalf("activity = %v, want one lesson_read day", days.rows)
	}
	for k, n := range days.rows {
		if !strings.HasSuffix(k, "|lesson_read") || n != 1 {
			t.Fatalf("activity = %v, the re-push counted again", days.rows)
		}
	}
}

func TestStreakFreezeAllowanceReadsBillingMeter(t *testing.T) {
	freeCap, proCap := 2, 6
	defs := map[string]entitlement.EntitlementDef{
		entitlementkit.MeterStreakFreezes: {Key: entitlementkit.MeterStreakFreezes, Kind: "meter", ResetPeriod: "month", Active: true},
	}
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.MeterStreakFreezes, Amount: &freeCap},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.MeterStreakFreezes, Amount: &proCap},
	}, defs)
	h := NewHandler(nil, nil)
	h.applyEntitlementEngine(engine)

	gotFree, freeSrc, err := h.streakFreezeAllowance(t.Context(), &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", PlanID: "free"})
	if err != nil || gotFree != 2 || freeSrc != "pro_monthly" {
		t.Fatalf("free meter override = (%d, %q, %v), want (2, pro_monthly, nil)", gotFree, freeSrc, err)
	}
	gotPro, proSrc, err := h.streakFreezeAllowance(t.Context(), &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active"})
	if err != nil || gotPro != 6 || proSrc != "pro_monthly" {
		t.Fatalf("pro meter override = (%d, %q, %v), want (6, pro_monthly, nil)", gotPro, proSrc, err)
	}

	unlimitedEngine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.MeterStreakFreezes},
	}, defs)
	h.applyEntitlementEngine(unlimitedEngine)
	gotUnlim, unlimSrc, err := h.streakFreezeAllowance(t.Context(), &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222", PlanID: "pro", SubscriptionStatus: "active"})
	if err != nil || gotUnlim != 31 || unlimSrc != "pro_monthly" {
		t.Fatalf("unlimited meter = (%d, %q, %v), want (31, pro_monthly, nil)", gotUnlim, unlimSrc, err)
	}
}
