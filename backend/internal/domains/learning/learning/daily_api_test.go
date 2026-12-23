package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type dailyTestStore struct {
	Store
	pool        []string
	challenges  map[string]string
	completions map[string][]DailyCompletionDTO
	listOwner   string
	poolScans   int
	// solved is the server-side solve evidence, keyed owner|item|day. `anySolve`
	// stands in for "this learner did the work today" so the tests that are about
	// something else (the pick, the streak, the placeholder) do not each have to
	// seed attested run_passed progress.
	solved      map[string]bool
	anySolve    bool
	evidenceFor []string
}

func newDailyTestStore(pool ...string) *dailyTestStore {
	return &dailyTestStore{
		pool:        pool,
		challenges:  map[string]string{},
		completions: map[string][]DailyCompletionDTO{},
		solved:      map[string]bool{},
		anySolve:    true,
	}
}

func (s *dailyTestStore) DailySolveEvidence(
	_ context.Context, ownerID, itemID string, date time.Time,
) (bool, error) {
	s.evidenceFor = append(s.evidenceFor, itemID)
	if s.anySolve {
		return true, nil
	}
	return s.solved[ownerID+"|"+itemID+"|"+utcDay(date).Format(dayLayout)], nil
}

func (s *dailyTestStore) FreeDailyPool(context.Context, int) ([]string, error) {
	s.poolScans++
	return s.pool, nil
}

func (s *dailyTestStore) DailyChallenge(_ context.Context, date time.Time) (string, error) {
	return dailyItemOrEmpty(s.challenges[utcDay(date).Format(dayLayout)]), nil
}

func (s *dailyTestStore) EnsureDailyChallenge(
	_ context.Context, date time.Time, itemID string,
) (string, error) {
	key := utcDay(date).Format(dayLayout)
	existing, claimed := s.challenges[key]
	// Mirrors the `do update … where item_id = placeholder` heal in SQL.
	if claimed && existing != dailyUnassignedItem {
		return dailyItemOrEmpty(existing), nil
	}
	if itemID == "" {
		return dailyItemOrEmpty(existing), nil
	}
	s.challenges[key] = itemID
	return itemID, nil
}

func (s *dailyTestStore) CompleteDailyChallenge(
	_ context.Context, ownerID string, date time.Time, itemID string,
) (bool, error) {
	key := utcDay(date).Format(dayLayout)
	// Mirrors the repository: the SHARED day row is claimed with a placeholder,
	// never with the caller's item.
	if _, ok := s.challenges[key]; !ok {
		s.challenges[key] = dailyUnassignedItem
	}
	for _, existing := range s.completions[ownerID] {
		if existing.Date == key {
			return false, nil
		}
	}
	s.completions[ownerID] = append(s.completions[ownerID], DailyCompletionDTO{
		Date: key, ItemID: itemID, CompletedAt: utcDay(date).Add(9 * time.Hour),
	})
	return true, nil
}

func (s *dailyTestStore) ListDailyCompletions(
	_ context.Context, ownerID string, limit int,
) ([]DailyCompletionDTO, error) {
	s.listOwner = ownerID
	rows := append([]DailyCompletionDTO(nil), s.completions[ownerID]...)
	sort.Slice(rows, func(i, j int) bool { return rows[i].Date > rows[j].Date })
	if len(rows) > limit {
		rows = rows[:limit]
	}
	return rows, nil
}

func serveDaily(
	t *testing.T, handler http.Handler, method, target, body string,
) *httptest.ResponseRecorder {
	t.Helper()
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, target, nil)
	} else {
		req = httptest.NewRequest(method, target, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

// --- the pick ---

func TestPickDailyItemIsStablePerUTCDayAndSharedByEveryLearner(t *testing.T) {
	pool := []string{"a", "b", "c", "d", "e", "f", "g"}
	day := time.Date(2026, 8, 5, 3, 0, 0, 0, time.UTC)

	first, err := pickDailyItem(pool, day)
	if err != nil {
		t.Fatalf("pick: %v", err)
	}
	// Same UTC day, wildly different wall clocks and zones: still the same item.
	for _, at := range []time.Time{
		day.Add(20 * time.Hour),
		day.In(time.FixedZone("NZDT", 13*3600)),
		day.In(time.FixedZone("HST", -10*3600)),
	} {
		got, err := pickDailyItem(pool, at)
		if err != nil {
			t.Fatalf("pick: %v", err)
		}
		if got != first {
			t.Fatalf("pick moved within one UTC day: %q vs %q", got, first)
		}
	}
	// The pool is the only other input — nothing learner-specific.
	next, err := pickDailyItem(pool, day.AddDate(0, 0, 1))
	if err != nil {
		t.Fatalf("pick: %v", err)
	}
	if next == first {
		t.Skip("collision on this pool size is legal; the invariant under test is stability")
	}
}

func TestPickDailyItemRefusesAnEmptyPool(t *testing.T) {
	if _, err := pickDailyItem(nil, time.Now()); err == nil {
		t.Fatal("want an error for an empty pool")
	}
}

// --- streak arithmetic ---

func day(y int, m time.Month, d int) time.Time {
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func TestDailyStreak(t *testing.T) {
	today := day(2026, 8, 5)
	cases := []struct {
		name string
		days []time.Time
		want int
	}{
		{"no history", nil, 0},
		{"today only", []time.Time{today}, 1},
		{"future only", []time.Time{today.AddDate(0, 0, 1)}, 0},
		{"future does not inflate today", []time.Time{today.AddDate(0, 0, 1), today}, 1},
		{"future does not hide yesterday", []time.Time{today.AddDate(0, 0, 2), today.AddDate(0, 0, -1)}, 1},
		{"future does not revive broken streak", []time.Time{today.AddDate(0, 0, 1), today.AddDate(0, 0, -2)}, 0},
		{
			"today and back",
			[]time.Time{today, day(2026, 8, 4), day(2026, 8, 3)},
			3,
		},
		{
			// The grace rule: an as-yet-undone today does not break a streak
			// earned through yesterday.
			"through yesterday",
			[]time.Time{day(2026, 8, 4), day(2026, 8, 3)},
			2,
		},
		{
			"broken two days ago",
			[]time.Time{day(2026, 8, 3), day(2026, 8, 2)},
			0,
		},
		{
			"gap in the middle",
			[]time.Time{today, day(2026, 8, 4), day(2026, 8, 1)},
			2,
		},
		{
			"crosses a month boundary",
			[]time.Time{day(2026, 8, 1), day(2026, 7, 31), day(2026, 7, 30)},
			0,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := dailyStreak(tc.days, today); got != tc.want {
				t.Fatalf("streak=%d want %d", got, tc.want)
			}
		})
	}
}

func TestDailyStreakSurvivesTravel(t *testing.T) {
	// The learner completes on three consecutive UTC days while flying between
	// UTC+13 and UTC-10. Only the UTC day matters, so the streak is 3 whichever
	// local clock the request carried.
	days := []time.Time{
		day(2026, 8, 5).Add(2 * time.Hour).In(time.FixedZone("NZDT", 13*3600)),
		day(2026, 8, 4).Add(23 * time.Hour).In(time.FixedZone("HST", -10*3600)),
		day(2026, 8, 3).Add(11 * time.Hour),
	}
	if got := dailyStreak(days, day(2026, 8, 5).Add(6*time.Hour)); got != 3 {
		t.Fatalf("streak=%d want 3 — a timezone change must not break a streak", got)
	}
}

func TestDailyStreakCrossesMonthAndYearBoundaries(t *testing.T) {
	days := []time.Time{day(2027, 1, 1), day(2026, 12, 31), day(2026, 12, 30)}
	if got := dailyStreak(days, day(2027, 1, 1)); got != 3 {
		t.Fatalf("streak=%d want 3 across the new year", got)
	}
}

func TestBestDailyStreakFindsTheLongestRun(t *testing.T) {
	days := []time.Time{
		day(2026, 8, 5),
		day(2026, 8, 1), day(2026, 7, 31), day(2026, 7, 30), day(2026, 7, 29),
	}
	if got := bestDailyStreak(days); got != 4 {
		t.Fatalf("best=%d want 4", got)
	}
}

// --- endpoints ---

func TestGetDailyReturnsTheDayItemStreakAndHistory(t *testing.T) {
	store := newDailyTestStore("alpha", "beta", "gamma")
	handler := NewHandler(store, coachingTestAuth{profile: signedInLearner()})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var state dailyState
	if err := json.NewDecoder(rec.Body).Decode(&state); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if state.Date != utcDay(time.Now()).Format(dayLayout) {
		t.Fatalf("date=%q want today's UTC day", state.Date)
	}
	if state.ItemID == "" {
		t.Fatal("itemId must be the server pick")
	}
	if state.Completed {
		t.Fatal("a fresh learner has not completed today")
	}
	if state.History == nil {
		t.Fatal("history must be an array, never null")
	}
	if store.listOwner != "learner-authenticated" {
		t.Fatalf("listOwner=%q want the caller — the read must be owner-scoped", store.listOwner)
	}
}

func TestDailyChallengeIsPublicButSavedHistoryNeedsPersonalization(t *testing.T) {
	for _, tc := range []struct {
		name string
		auth coachingTestAuth
	}{
		{name: "guest"},
		{name: "free", auth: coachingTestAuth{profile: signedInLearner()}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := newDailyTestStore("alpha")
			h := NewHandler(store, tc.auth)
			h.applyEntitlementEngine(freeLearningTestEngine())
			mux := http.NewServeMux()
			h.Register(mux)
			rec := serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var state dailyState
			if err := json.NewDecoder(rec.Body).Decode(&state); err != nil {
				t.Fatal(err)
			}
			if state.ItemID == "" || state.History == nil || store.listOwner != "" {
				t.Fatalf("public challenge should omit account history: state=%+v owner=%q", state, store.listOwner)
			}
		})
	}
}

func TestGetDailyIsIdenticalAcrossLearnersAndDevices(t *testing.T) {
	store := newDailyTestStore("alpha", "beta", "gamma", "delta")
	pick := func(id string) string {
		handler := NewHandler(store, coachingTestAuth{
			profile: &identitykit.Profile{ID: id, IsAnonymous: false},
		})
		mux := http.NewServeMux()
		handler.Register(mux)
		rec := serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
		var state dailyState
		if err := json.NewDecoder(rec.Body).Decode(&state); err != nil {
			t.Fatalf("decode: %v", err)
		}
		return state.ItemID
	}

	first := pick("learner-one")
	if got := pick("learner-two"); got != first {
		t.Fatalf("learners got different dailies: %q vs %q", got, first)
	}
	if got := pick("learner-one"); got != first {
		t.Fatalf("the same learner got a different daily on a second device: %q vs %q", got, first)
	}
}

func TestGetDailyDegradesWhenTheCatalogIsEmpty(t *testing.T) {
	store := newDailyTestStore()
	handler := NewHandler(store, coachingTestAuth{profile: signedInLearner()})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 — an unseeded catalog must not fail the surface", rec.Code)
	}
	var state dailyState
	if err := json.NewDecoder(rec.Body).Decode(&state); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if state.ItemID != "" {
		t.Fatalf("itemId=%q want empty so the client keeps its offline pick", state.ItemID)
	}
}

func newDailyMux(store Store, p *identitykit.Profile) *http.ServeMux {
	handler := NewHandler(store, coachingTestAuth{profile: p})
	mux := http.NewServeMux()
	handler.Register(mux)
	return mux
}

func TestCompleteDailyCannotNameTheSharedDailyForEveryoneElse(t *testing.T) {
	// Empty catalog, so the server has no pick and the client's own offline item
	// is the only one on the wire. It must stay private to that learner: the day
	// row is shared, and a client that could write it would choose what every
	// other learner is shown.
	store := newDailyTestStore()
	attacker := newDailyMux(store, &identitykit.Profile{ID: "learner-one"})
	rec := serveDaily(t, attacker, http.MethodPost, "/api/learning/daily/complete",
		`{"itemId":"attacker-chosen-item"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}

	victim := newDailyMux(store, &identitykit.Profile{ID: "learner-two"})
	rec = serveDaily(t, victim, http.MethodGet, "/api/learning/daily", "")
	var state dailyState
	if err := json.NewDecoder(rec.Body).Decode(&state); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if state.ItemID != "" {
		t.Fatalf("itemId=%q — a client's own pick leaked into the shared daily", state.ItemID)
	}
	// The learner's own history still remembers what they actually did.
	if rows := store.completions["learner-one"]; len(rows) != 1 ||
		rows[0].ItemID != "attacker-chosen-item" {
		t.Fatalf("completions=%+v want the client pick kept on the private row", rows)
	}
}

func TestGetDailyNeverReturnsThePlaceholderAsAnItem(t *testing.T) {
	// A completion on an unseeded day claims the row with a placeholder; the
	// client must see "no pick", not a catalog id that resolves to nothing.
	store := newDailyTestStore()
	mux := newDailyMux(store, signedInLearner())
	serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete",
		`{"itemId":"client-offline-pick"}`)

	rec := serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
	var state dailyState
	if err := json.NewDecoder(rec.Body).Decode(&state); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if state.ItemID != "" {
		t.Fatalf("itemId=%q want empty — the placeholder is not a catalog id", state.ItemID)
	}

	// And once the catalog is seeded the day heals rather than staying stuck.
	store.pool = []string{"alpha", "beta"}
	rec = serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
	if err := json.NewDecoder(rec.Body).Decode(&state); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if state.ItemID == "" {
		t.Fatal("a placeholder day must accept a real pick once the catalog arrives")
	}
}

func TestGetDailySkipsThePoolScanOnceTheDayIsClaimed(t *testing.T) {
	store := newDailyTestStore("alpha", "beta", "gamma")
	mux := newDailyMux(store, signedInLearner())

	serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
	if store.poolScans != 1 {
		t.Fatalf("poolScans=%d want 1 on the first request of the day", store.poolScans)
	}
	for i := 0; i < 5; i++ {
		serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
	}
	if store.poolScans != 1 {
		t.Fatalf("poolScans=%d — a decided day must not re-scan the catalog on every read",
			store.poolScans)
	}
}

func TestCompleteDailyAdvancesTheStreakAndIsIdempotent(t *testing.T) {
	store := newDailyTestStore("alpha", "beta")
	// Seed yesterday so today's completion extends a real streak.
	yesterday := utcDay(time.Now()).AddDate(0, 0, -1)
	store.completions["learner-authenticated"] = []DailyCompletionDTO{{
		Date: yesterday.Format(dayLayout), ItemID: "alpha", CompletedAt: yesterday,
	}}
	handler := NewHandler(store, coachingTestAuth{profile: signedInLearner()})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete", `{}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	var out struct {
		Completed   bool `json:"completed"`
		AlreadyDone bool `json:"alreadyDone"`
		Streak      int  `json:"streak"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if !out.Completed || out.AlreadyDone {
		t.Fatalf("out=%+v want a fresh completion", out)
	}
	if out.Streak != 2 {
		t.Fatalf("streak=%d want 2", out.Streak)
	}

	rec = serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete", `{}`)
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil {
		t.Fatalf("decode replay: %v", err)
	}
	if !out.AlreadyDone {
		t.Fatal("a replay must report alreadyDone")
	}
	if out.Streak != 2 {
		t.Fatalf("streak=%d want 2 — a replay must not advance the streak", out.Streak)
	}
	if len(store.completions["learner-authenticated"]) != 2 {
		t.Fatalf("stored %d completions want 2 (yesterday + today)",
			len(store.completions["learner-authenticated"]))
	}
}

func TestCompleteDailyRefusesWithoutServerSideSolveEvidence(t *testing.T) {
	// The whole exploit: a bare POST used to buy a streak day.
	store := newDailyTestStore("alpha")
	store.anySolve = false
	yesterday := utcDay(time.Now()).AddDate(0, 0, -1)
	store.completions["learner-authenticated"] = []DailyCompletionDTO{{
		Date: yesterday.Format(dayLayout), ItemID: "alpha", CompletedAt: yesterday,
	}}
	mux := newDailyMux(store, signedInLearner())

	rec := serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete", `{}`)

	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.completions["learner-authenticated"]) != 1 {
		t.Fatalf("completions=%+v — an unsolved POST recorded a streak day",
			store.completions["learner-authenticated"])
	}

	// And once the learner has actually solved today's item, it goes through.
	today := utcDay(time.Now()).Format(dayLayout)
	store.solved["learner-authenticated|"+store.challenges[today]+"|"+today] = true
	rec = serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete", `{}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.completions["learner-authenticated"]) != 2 {
		t.Fatal("a solved daily must still record the completion")
	}
}

func TestCompleteDailyChecksEvidenceAgainstTheServersItemNotTheClients(t *testing.T) {
	// A learner who solved some easy problem must not be able to redirect the
	// evidence check at it by naming it in the body.
	store := newDailyTestStore("alpha", "beta", "gamma")
	store.anySolve = false
	mux := newDailyMux(store, signedInLearner())
	today := utcDay(time.Now()).Format(dayLayout)

	rec := serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete",
		`{"itemId":"something-else-i-solved"}`)
	if rec.Code != http.StatusConflict {
		t.Fatalf("status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.evidenceFor) != 1 || store.evidenceFor[0] == "something-else-i-solved" {
		t.Fatalf("evidence was checked against %v — the client chose the item",
			store.evidenceFor)
	}
	if store.evidenceFor[0] != store.challenges[today] {
		t.Fatalf("evidence item=%q want the day's server pick %q",
			store.evidenceFor[0], store.challenges[today])
	}
}

func TestCompleteDailyRefusesWhenThereIsNothingToCheckAgainst(t *testing.T) {
	// No server pick and no client pick: there is no item whose solve could be
	// verified, which is exactly the bare POST this endpoint no longer accepts.
	store := newDailyTestStore()
	mux := newDailyMux(store, signedInLearner())

	rec := serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete", `{}`)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.completions["learner-authenticated"]) != 0 {
		t.Fatal("an itemless POST recorded a completion")
	}
}

func TestCompleteDailyIgnoresAClientSuppliedDate(t *testing.T) {
	store := newDailyTestStore("alpha")
	handler := NewHandler(store, coachingTestAuth{profile: signedInLearner()})
	mux := http.NewServeMux()
	handler.Register(mux)

	// A backfill attempt: the body names an old date and a fat streak. Neither
	// field exists on the wire contract, and the stored row must be today's.
	rec := serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete",
		`{"date":"2020-01-01","challengeDate":"2020-01-01","streak":365}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	rows := store.completions["learner-authenticated"]
	if len(rows) != 1 {
		t.Fatalf("stored %d completions want 1", len(rows))
	}
	if rows[0].Date != utcDay(time.Now()).Format(dayLayout) {
		t.Fatalf("stored date=%q want today's UTC day", rows[0].Date)
	}
}

func TestCompleteDailyAcceptsAnEmptyBody(t *testing.T) {
	store := newDailyTestStore("alpha")
	handler := NewHandler(store, coachingTestAuth{profile: signedInLearner()})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := serveDaily(t, mux, http.MethodPost, "/api/learning/daily/complete", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.completions["learner-authenticated"]) != 1 {
		t.Fatal("an empty POST must still record the completion")
	}
}

func TestDailyRoutesRequireASignedInLearner(t *testing.T) {
	handler := NewHandler(newDailyTestStore("alpha"), coachingTestAuth{
		profile: &identitykit.Profile{ID: "guest", IsAnonymous: true},
	})
	mux := http.NewServeMux()
	handler.Register(mux)

	for _, tc := range []struct{ method, target, body string }{
		{http.MethodGet, "/api/learning/daily", ""},
		{http.MethodPost, "/api/learning/daily/complete", `{}`},
	} {
		rec := serveDaily(t, mux, tc.method, tc.target, tc.body)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s %s status=%d want 401", tc.method, tc.target, rec.Code)
		}
	}
}

func TestDailyRoutesDegradeWithoutAStore(t *testing.T) {
	handler := NewHandler(struct{ Store }{}, coachingTestAuth{profile: signedInLearner()})
	mux := http.NewServeMux()
	handler.Register(mux)

	rec := serveDaily(t, mux, http.MethodGet, "/api/learning/daily", "")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d want 503", rec.Code)
	}
}

// A solve at 23:59:50 whose completion lands just after UTC midnight counts for
// the day it was solved; outside the grace window it does not.
func TestPreviousDailyInGraceCreditsYesterdaysSolve(t *testing.T) {
	store := newDailyTestStore()
	store.anySolve = false
	midnight := time.Date(2026, 11, 3, 0, 0, 0, 0, time.UTC)
	yesterday := midnight.AddDate(0, 0, -1).Format(dayLayout)
	store.challenges[yesterday] = "alpha"
	store.solved["learner-1|alpha|"+yesterday] = true

	day, item, ok, err := previousDailyInGrace(context.Background(), store, "learner-1", midnight.Add(5*time.Second))
	if err != nil || !ok || item != "alpha" || day.Format(dayLayout) != yesterday {
		t.Fatalf("grace completion = %s %q %v %v; want yesterday's alpha", day, item, ok, err)
	}
	if _, _, ok, _ := previousDailyInGrace(context.Background(), store, "learner-1", midnight.Add(time.Hour)); ok {
		t.Fatal("a completion an hour past midnight must not land on yesterday")
	}
	delete(store.solved, "learner-1|alpha|"+yesterday)
	if _, _, ok, _ := previousDailyInGrace(context.Background(), store, "learner-1", midnight.Add(5*time.Second)); ok {
		t.Fatal("yesterday's item without solve evidence must not be credited")
	}
}

func TestPreviousDailyInGraceCanonicalizesRetiredTwin(t *testing.T) {
	store := newDailyTestStore()
	store.anySolve = false
	midnight := time.Date(2026, 11, 3, 0, 0, 0, 0, time.UTC)
	yesterday := midnight.AddDate(0, 0, -1).Format(dayLayout)
	store.challenges[yesterday] = "prep-strings-longest-substring-with-unique"
	store.solved["learner-1|longest-substring|"+yesterday] = true

	day, item, ok, err := previousDailyInGrace(context.Background(), store, "learner-1", midnight.Add(5*time.Second))
	if err != nil || !ok || item != "longest-substring" || day.Format(dayLayout) != yesterday {
		t.Fatalf("grace completion for retired twin = %s %q %v %v; want canonical longest-substring", day, item, ok, err)
	}
}
