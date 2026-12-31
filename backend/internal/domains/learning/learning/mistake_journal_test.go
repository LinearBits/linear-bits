package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

type commercialLearningFakeStore struct {
	Store
	mu       sync.Mutex
	mistakes []MistakeEntry
	freezes  []time.Time
	spentAt  []time.Time // spentAt[i] is when freezes[i] was spent
}

func (f *commercialLearningFakeStore) ListMistakeEntries(_ context.Context, _ string, includeResolved bool, _ int) ([]MistakeEntry, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := make([]MistakeEntry, 0, len(f.mistakes))
	for _, m := range f.mistakes {
		if !includeResolved && m.ResolvedAt != nil {
			continue
		}
		out = append(out, m)
	}
	return out, nil
}

func (f *commercialLearningFakeStore) CreateMistakeEntry(_ context.Context, _ string, in MistakeEntryInput, now time.Time) (MistakeEntry, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	entry := MistakeEntry{
		ID:            "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
		SourceKind:    in.SourceKind,
		ItemID:        in.ItemID,
		Title:         in.Title,
		Topic:         in.Topic,
		RootCause:     in.RootCause,
		PromptExcerpt: in.PromptExcerpt,
		Takeaway:      in.Takeaway,
		Confidence:    in.Confidence,
		NextReviewAt:  now,
		ReviewCount:   0,
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	f.mistakes = append(f.mistakes, entry)
	return entry, nil
}

func (f *commercialLearningFakeStore) UpdateMistakeEntry(_ context.Context, _, id string, takeaway, rootCause *string, confidence *int, advanceReview, resolve, reopen bool, now time.Time) (*MistakeEntry, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for i := range f.mistakes {
		if f.mistakes[i].ID != id {
			continue
		}
		if takeaway != nil {
			f.mistakes[i].Takeaway = *takeaway
		}
		if rootCause != nil {
			f.mistakes[i].RootCause = *rootCause
		}
		if confidence != nil {
			f.mistakes[i].Confidence = *confidence
		}
		if advanceReview {
			f.mistakes[i].ReviewCount++
			f.mistakes[i].NextReviewAt = now.Add(time.Duration(nextReviewDelayDays(f.mistakes[i].Confidence, f.mistakes[i].ReviewCount)) * 24 * time.Hour)
		}
		if reopen {
			f.mistakes[i].ResolvedAt = nil
		} else if resolve {
			t := now
			f.mistakes[i].ResolvedAt = &t
		}
		f.mistakes[i].UpdatedAt = now
		copyEntry := f.mistakes[i]
		return &copyEntry, nil
	}
	return nil, nil
}

func (f *commercialLearningFakeStore) DeleteMistakeEntry(_ context.Context, _, id string) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for i := range f.mistakes {
		if f.mistakes[i].ID == id {
			f.mistakes = append(f.mistakes[:i], f.mistakes[i+1:]...)
			return true, nil
		}
	}
	return false, nil
}

func (f *commercialLearningFakeStore) ListStreakFreezes(_ context.Context, _ string, _ time.Time) ([]time.Time, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	out := append([]time.Time(nil), f.freezes...)
	return out, nil
}

func (f *commercialLearningFakeStore) CountStreakFreezesSpent(_ context.Context, _ string, now time.Time, loc *time.Location) (int, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.spentInMonth(now, loc), nil
}

func (f *commercialLearningFakeStore) spentInMonth(now time.Time, loc *time.Location) int {
	from, to := streakFreezeMonth(now, loc)
	used := 0
	for _, at := range f.spentAt {
		if !at.Before(from) && at.Before(to) {
			used++
		}
	}
	return used
}

func (f *commercialLearningFakeStore) UseStreakFreeze(_ context.Context, _ string, freezeDate time.Time, _ string, allowance int, now time.Time, loc *time.Location) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	target := utcDay(freezeDate)
	for _, existing := range f.freezes {
		if existing.Equal(target) {
			return nil
		}
	}
	if f.spentInMonth(now, loc) >= allowance {
		return errStreakFreezeLimit
	}
	f.freezes = append(f.freezes, target)
	f.spentAt = append(f.spentAt, now)
	return nil
}

func TestMistakeJournalLifecycleAndSpacedReview(t *testing.T) {
	t.Parallel()
	store := &commercialLearningFakeStore{}
	h := NewHandler(store, proAuth())
	mux := http.NewServeMux()
	h.Register(mux)

	// 1. Reject missing title
	badRec := httptest.NewRecorder()
	mux.ServeHTTP(badRec, httptest.NewRequest(http.MethodPost, "/api/learning/mistake-journal", strings.NewReader(`{"sourceKind":"problem"}`)))
	if badRec.Code != http.StatusBadRequest {
		t.Fatalf("empty title status = %d, want 400", badRec.Code)
	}

	// 2. Create mistake entry
	createRec := httptest.NewRecorder()
	mux.ServeHTTP(createRec, httptest.NewRequest(http.MethodPost, "/api/learning/mistake-journal", strings.NewReader(`{
		"sourceKind":"mock_interview",
		"itemId":"system-design-rate-limiter",
		"title":"Token Bucket Distributed Sync",
		"topic":"Distributed Systems",
		"rootCause":"edge_case",
		"takeaway":"Account for Redis clock skew & atomic Lua refill",
		"confidence":2
	}`)))
	if createRec.Code != http.StatusCreated {
		t.Fatalf("create status = %d: %s", createRec.Code, createRec.Body.String())
	}
	var created struct {
		Entry MistakeEntry `json:"entry"`
	}
	if err := json.Unmarshal(createRec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode create: %v", err)
	}
	if created.Entry.ID == "" || created.Entry.SourceKind != "mock_interview" {
		t.Fatalf("unexpected entry: %+v", created.Entry)
	}

	// 3. List reports 1 due item
	listRec := httptest.NewRecorder()
	mux.ServeHTTP(listRec, httptest.NewRequest(http.MethodGet, "/api/learning/mistake-journal", nil))
	if listRec.Code != http.StatusOK || !strings.Contains(listRec.Body.String(), `"dueCount":1`) {
		t.Fatalf("list = %d: %s", listRec.Code, listRec.Body.String())
	}

	// 4. Advance spaced review + resolve
	patchRec := httptest.NewRecorder()
	mux.ServeHTTP(patchRec, httptest.NewRequest(http.MethodPatch, "/api/learning/mistake-journal/"+created.Entry.ID, strings.NewReader(`{
		"advanceReview":true,
		"confidence":4,
		"resolve":true
	}`)))
	if patchRec.Code != http.StatusOK {
		t.Fatalf("patch status = %d: %s", patchRec.Code, patchRec.Body.String())
	}
	var patched struct {
		Entry MistakeEntry `json:"entry"`
	}
	_ = json.Unmarshal(patchRec.Body.Bytes(), &patched)
	if patched.Entry.ReviewCount != 1 || patched.Entry.ResolvedAt == nil {
		t.Fatalf("expected reviewCount=1 & resolvedAt set, got %+v", patched.Entry)
	}

	// 5. Default list hides resolved, includeResolved=1 shows it
	openRec := httptest.NewRecorder()
	mux.ServeHTTP(openRec, httptest.NewRequest(http.MethodGet, "/api/learning/mistake-journal", nil))
	if !strings.Contains(openRec.Body.String(), `"dueCount":0`) || strings.Contains(openRec.Body.String(), "Token Bucket") {
		t.Fatalf("expected resolved item hidden from active list: %s", openRec.Body.String())
	}

	// 6. Delete
	delRec := httptest.NewRecorder()
	mux.ServeHTTP(delRec, httptest.NewRequest(http.MethodDelete, "/api/learning/mistake-journal/"+created.Entry.ID, nil))
	if delRec.Code != http.StatusOK {
		t.Fatalf("delete status = %d: %s", delRec.Code, delRec.Body.String())
	}
}

func TestDailyStreakWithFreezesMathAndMonthlyAllowance(t *testing.T) {
	t.Parallel()
	day := func(d int) time.Time { return time.Date(2026, 11, d, 12, 0, 0, 0, time.UTC) }
	today := day(19)
	studied := []time.Time{day(19), day(17), day(16)}
	freezes := []time.Time{day(18)}

	if got, _ := streakFromDays(studied, nil, today); got != 1 {
		t.Fatalf("without freeze streak = %d, want 1", got)
	}
	if got, _ := streakFromDays(studied, freezes, today); got != 3 {
		t.Fatalf("with freeze bridging day 18 streak = %d, want 3", got)
	}
	// Freeze alone with zero active days yields 0.
	if got, _ := streakFromDays(nil, freezes, today); got != 0 {
		t.Fatalf("freeze-only streak = %d, want 0", got)
	}

	// The clock is pinned: a freeze is charged to the month it is spent in.
	freezeAt := func(t *testing.T, mux http.Handler, date string) *httptest.ResponseRecorder {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/learning/streak-freezes", strings.NewReader(`{"date":"`+date+`"}`)))
		return rec
	}
	type freezeSummary struct {
		TokensAvailable   int `json:"tokensAvailable"`
		MonthlyAllowance  int `json:"monthlyAllowance"`
		UsedThisMonth     int `json:"usedThisMonth"`
		StreakWithFreezes int `json:"streakWithFreezes"`
	}
	summaryOf := func(t *testing.T, rec *httptest.ResponseRecorder) freezeSummary {
		t.Helper()
		var sum freezeSummary
		if err := json.Unmarshal(rec.Body.Bytes(), &sum); err != nil {
			t.Fatalf("decode %q: %v", rec.Body.String(), err)
		}
		return sum
	}
	newMux := func(now time.Time) (http.Handler, *time.Time) {
		clock := now
		actStore := newMemoryActivityDays()
		_ = actStore.RecordActivityDay(context.Background(), freeAuth().profile.ID, ActivityRecall, now.AddDate(0, 0, -2))
		_ = actStore.RecordActivityDay(context.Background(), freeAuth().profile.ID, ActivityRecall, now)
		h := NewHandler(&commercialLearningFakeStore{}, freeAuth())
		h.activityDays = actStore
		h.now = func() time.Time { return clock }
		mux := http.NewServeMux()
		h.Register(mux)
		return mux, &clock
	}

	mid := time.Date(2026, 11, 19, 15, 0, 0, 0, time.UTC)
	mux, _ := newMux(mid)
	// Free allowance is 1/month: first succeeds, second distinct date returns 429.
	rec1 := freezeAt(t, mux, "2026-11-18")
	if rec1.Code != http.StatusOK {
		t.Fatalf("first freeze status = %d: %s", rec1.Code, rec1.Body.String())
	}
	if sum := summaryOf(t, rec1); sum.MonthlyAllowance != freeMonthlyStreakFreezes || sum.TokensAvailable != 0 || sum.StreakWithFreezes != 2 {
		t.Fatalf("unexpected free quota summary: %+v", sum)
	}
	// Same date is idempotent
	if rec := freezeAt(t, mux, "2026-11-18"); rec.Code != http.StatusOK {
		t.Fatalf("idempotent freeze status = %d: %s", rec.Code, rec.Body.String())
	}
	// Another missed date exceeds the monthly cap of 1 (the 17th was studied)
	if rec := freezeAt(t, mux, "2026-11-16"); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 when monthly tokens exhausted, got %d: %s", rec.Code, rec.Body.String())
	}

	// On the 1st, freezing yesterday (last month's day) spends this month's
	// token: GET then says none are left, and the next freeze is refused.
	first := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
	mux, clock := newMux(first.AddDate(0, 0, -2))
	if rec := freezeAt(t, mux, "2026-11-28"); rec.Code != http.StatusOK {
		t.Fatalf("November freeze status = %d: %s", rec.Code, rec.Body.String())
	}
	*clock = first
	list := httptest.NewRecorder()
	mux.ServeHTTP(list, httptest.NewRequest(http.MethodGet, "/api/learning/streak-freezes", nil))
	if sum := summaryOf(t, list); list.Code != http.StatusOK || sum.TokensAvailable != 1 || sum.UsedThisMonth != 0 {
		t.Fatalf("1st of month summary status=%d %+v, want a fresh token", list.Code, sum)
	}
	rec := freezeAt(t, mux, "2026-11-30")
	if sum := summaryOf(t, rec); rec.Code != http.StatusOK || sum.TokensAvailable != 0 || sum.UsedThisMonth != 1 {
		t.Fatalf("freeze for last month's day on the 1st status=%d %+v", rec.Code, sum)
	}
	list = httptest.NewRecorder()
	mux.ServeHTTP(list, httptest.NewRequest(http.MethodGet, "/api/learning/streak-freezes", nil))
	if sum := summaryOf(t, list); sum.TokensAvailable != 0 {
		t.Fatalf("summary after spending December's token = %+v", sum)
	}
	if rec := freezeAt(t, mux, "2026-11-26"); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("second December freeze status = %d, want 429", rec.Code)
	}
}

// The month follows the learner's time zone: 23:30 UTC on Nov 30 is already
// December in Tokyo, so a token spent then is December's.
func TestStreakFreezeMonthUsesLearnerZone(t *testing.T) {
	t.Parallel()
	tokyo, err := time.LoadLocation("Asia/Tokyo")
	if err != nil {
		t.Skip(err)
	}
	now := time.Date(2026, 11, 30, 23, 30, 0, 0, time.UTC)
	from, to := streakFreezeMonth(now, tokyo)
	if want := time.Date(2026, 12, 1, 0, 0, 0, 0, tokyo); !from.Equal(want) || !to.Equal(want.AddDate(0, 1, 0)) {
		t.Fatalf("Tokyo month = [%v, %v), want December", from, to)
	}
	if from, _ := streakFreezeMonth(now, time.UTC); from.Month() != time.November {
		t.Fatalf("UTC month starts %v, want November", from)
	}
}

func TestClampRuneStringDropsNUL(t *testing.T) {
	t.Parallel()
	if got := clampRuneString("  a\x00b  ", 160); got != "ab" {
		t.Fatalf("clampRuneString = %q, want NUL dropped and trimmed", got)
	}
	if got := clampRuneString("\x00abc", 2); got != "ab" {
		t.Fatalf("clampRuneString clip = %q", got)
	}
}

func TestDailyStreakWithFreezesCoversTheWholeScan(t *testing.T) {
	t.Parallel()
	today := time.Date(2026, 11, 26, 0, 0, 0, 0, time.UTC)
	days := make([]time.Time, 0, dailyStreakScan)
	for i := 0; i < 380; i++ {
		days = append(days, today.AddDate(0, 0, -i))
	}
	frozen, best := streakFromDays(days, nil, today)
	if plain := dailyStreak(days, today); plain != 380 || frozen != plain || best != plain {
		t.Fatalf("streak=%d currentWithFreezes=%d bestWithFreezes=%d, want 380", plain, frozen, best)
	}
}
