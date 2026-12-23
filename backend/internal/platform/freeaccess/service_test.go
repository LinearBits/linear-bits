package freeaccess

import (
	"bytes"
	"context"
	"log/slog"
	"reflect"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// primed builds a service whose caches are already populated, so the policy
// logic can be exercised without a database.
func primed(set Settings, ids ...string) *Service {
	s := &Service{}
	s.settings.Store(&cachedSettings{value: sanitize(set), loadedAt: time.Now()})
	rank := make(map[string]int, len(ids))
	for i, id := range ids {
		if _, dup := rank[id]; !dup {
			rank[id] = i
		}
	}
	s.list.Store(&cachedList{ids: ids, rank: rank, loadedAt: time.Now()})
	return s
}

func TestDefaultSettingsNeverClampTheCatalog(t *testing.T) {
	s := DefaultSettings()
	if s.Enabled || s.TemplateID != DefaultTemplateID || s.GuestTasteCount != DefaultGuestTasteCount {
		t.Fatalf("fallback must leave the curated gate off: %+v", s)
	}
}

func TestNoDatabaseMeansNotConfigured(t *testing.T) {
	// Local dev without DATABASE_URL, and the moment before wiring exists.
	svc := &Service{}
	if svc.Enabled(t.Context()) {
		t.Fatal("a service with no database must report the switch off")
	}
	if svc.Active(t.Context()) {
		t.Fatal("a service with no database must report the gate inactive")
	}
	if got := svc.ItemIDs(t.Context()); len(got) != 0 {
		t.Fatalf("ItemIDs with no database = %v, want empty", got)
	}
	if got := svc.Rank(t.Context(), "two-sum-sorted"); got != -1 {
		t.Fatalf("Rank with no database = %d, want -1", got)
	}
	if svc.GuestPracticeable(t.Context(), "two-sum-sorted") {
		t.Fatal("GuestPracticeable with no database must be false")
	}
}

func TestNilServiceIsInert(t *testing.T) {
	// A nil *Service is how "curated free set not wired" is expressed at the call
	// sites. It must never claim the gate is on, or removing the wiring would
	// clamp the catalog instead of restoring pre-feature behaviour.
	var s *Service
	if s.Enabled(t.Context()) || s.Active(t.Context()) {
		t.Fatal("nil service must report the gate inactive")
	}
	if got := s.ItemIDs(t.Context()); len(got) != 0 {
		t.Fatalf("nil service ItemIDs = %v, want empty", got)
	}
	if got := s.Rank(t.Context(), "two-sum-sorted"); got != -1 {
		t.Fatalf("nil service Rank = %d, want -1", got)
	}
	if s.GuestPracticeable(t.Context(), "two-sum-sorted") {
		t.Fatal("nil service GuestPracticeable must be false")
	}
	// Invalidation on a nil service is a no-op.
	s.InvalidateList()
}

func TestActiveIsFalseWhenTheCuratedListIsEmpty(t *testing.T) {
	// The invariant that keeps an empty or unreadable list from meaning "nothing
	// is practiceable": switched on, but with no curated items, the gate is
	// inactive and the legacy rule stays in charge.
	s := primed(Settings{Enabled: true, GuestTasteCount: 1, TemplateID: DefaultTemplateID})
	if !s.Enabled(t.Context()) {
		t.Fatal("Enabled must report the raw switch")
	}
	if s.Active(t.Context()) {
		t.Fatal("an empty curated list must leave the gate INACTIVE")
	}
}

func TestActiveAndRankFollowAuthoredOrder(t *testing.T) {
	s := primed(
		Settings{Enabled: true, GuestTasteCount: 1, TemplateID: DefaultTemplateID},
		"two-sum-sorted", "valid-palindrome-core", "binary-search",
	)
	if !s.Active(t.Context()) {
		t.Fatal("switched on with a non-empty list must be active")
	}
	for id, want := range map[string]int{
		"two-sum-sorted":        0,
		"valid-palindrome-core": 1,
		"binary-search":         2,
		"edit-distance":         -1,
		"":                      -1,
	} {
		if got := s.Rank(t.Context(), id); got != want {
			t.Errorf("Rank(%q) = %d, want %d", id, got, want)
		}
	}
	// Whitespace from a URL or a hand-edited admin field must not read as a
	// different problem than the one that was curated.
	if got := s.Rank(t.Context(), "  binary-search  "); got != 2 {
		t.Fatalf("Rank with surrounding whitespace = %d, want 2", got)
	}
}

func TestItemIDsHandsBackACopy(t *testing.T) {
	// Callers sort and filter this list; mutating it must not silently rewrite
	// which problems are free for every other request on the process.
	s := primed(
		Settings{Enabled: true, GuestTasteCount: 1, TemplateID: DefaultTemplateID},
		"two-sum-sorted", "binary-search",
	)
	got := s.ItemIDs(t.Context())
	got[0] = "mutated"
	if again := s.ItemIDs(t.Context()); again[0] != "two-sum-sorted" {
		t.Fatalf("cached list was mutated through the returned slice: %v", again)
	}
}

func TestGuestPracticeableCoversOnlyTheLeadingTaste(t *testing.T) {
	s := primed(
		Settings{Enabled: true, GuestTasteCount: 1, TemplateID: DefaultTemplateID},
		"two-sum-sorted", "valid-palindrome-core", "binary-search",
	)
	if !s.GuestPracticeable(t.Context(), "two-sum-sorted") {
		t.Fatal("index 0 is the guest taste problem")
	}
	for _, id := range []string{"valid-palindrome-core", "binary-search", "edit-distance"} {
		if s.GuestPracticeable(t.Context(), id) {
			t.Errorf("guest must not practice %q with guestTasteCount=1", id)
		}
	}

	// A wider taste window walks forward through the authored order.
	wide := primed(
		Settings{Enabled: true, GuestTasteCount: 2, TemplateID: DefaultTemplateID},
		"two-sum-sorted", "valid-palindrome-core", "binary-search",
	)
	if !wide.GuestPracticeable(t.Context(), "valid-palindrome-core") {
		t.Fatal("guestTasteCount=2 must cover index 1")
	}
	if wide.GuestPracticeable(t.Context(), "binary-search") {
		t.Fatal("guestTasteCount=2 must not cover index 2")
	}

	// Zero means no anonymous practice at all, and must not wrap into "all".
	none := primed(
		Settings{Enabled: true, GuestTasteCount: 0, TemplateID: DefaultTemplateID},
		"two-sum-sorted",
	)
	if none.GuestPracticeable(t.Context(), "two-sum-sorted") {
		t.Fatal("guestTasteCount=0 must grant no anonymous practice")
	}
}

func TestGuestPracticeableIsFalseWhileTheGateIsOff(t *testing.T) {
	// With the feature off the legacy rule decides what a guest may practice, so
	// this package must not claim authority over the answer.
	s := primed(
		Settings{Enabled: false, GuestTasteCount: 1, TemplateID: DefaultTemplateID},
		"two-sum-sorted",
	)
	if s.GuestPracticeable(t.Context(), "two-sum-sorted") {
		t.Fatal("an inactive gate must not report guest practice access")
	}
	// Membership questions are still answerable while the feature is off.
	if got := s.Rank(t.Context(), "two-sum-sorted"); got != 0 {
		t.Fatalf("Rank must answer membership regardless of the switch, got %d", got)
	}
}

func TestSanitizeClampsHostileSettings(t *testing.T) {
	got := sanitize(Settings{Enabled: true, GuestTasteCount: -5, TemplateID: "   "})
	if got.GuestTasteCount != 0 {
		t.Fatalf("negative guestTasteCount = %d, want clamped to 0", got.GuestTasteCount)
	}
	if got.TemplateID != DefaultTemplateID {
		t.Fatalf("blank templateId = %q, want %q", got.TemplateID, DefaultTemplateID)
	}
	if kept := sanitize(Settings{TemplateID: "  custom-free  "}); kept.TemplateID != "custom-free" {
		t.Fatalf("templateId = %q, want trimmed 'custom-free'", kept.TemplateID)
	}
}

func TestInvalidateForcesAReload(t *testing.T) {
	// A plan-template change must drop the cached curated list.
	s := primed(
		Settings{Enabled: true, GuestTasteCount: 1, TemplateID: DefaultTemplateID},
		"two-sum-sorted",
	)
	if !s.Active(t.Context()) {
		t.Fatal("primed service should start active")
	}
	s.InvalidateList()
	if s.Active(t.Context()) {
		t.Fatal("InvalidateList must drop the cached curated list")
	}
}

func TestSettingsCancelledContextDoesNotCacheFallback(t *testing.T) {
	// A cancelled caller that misses the cache falls back to "off". Caching that
	// fallback would pin every other request off for the TTL — including ones
	// that would have read an enabled row — so a single disconnect could open
	// the full library to free accounts for fifteen seconds.
	s := &Service{}
	s.settings.Store(&cachedSettings{
		value:    Settings{Enabled: true, GuestTasteCount: 1, TemplateID: DefaultTemplateID},
		loadedAt: time.Now().Add(-cacheTTL - time.Second),
	})
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	got := s.Settings(ctx)
	if got.Enabled {
		t.Fatalf("cancelled read with no database must fall back to off: %+v", got)
	}
	cached := s.settings.Load()
	if cached == nil || !cached.value.Enabled {
		t.Fatal("cancelled fallback must not overwrite the prior settings cache")
	}
}

func TestListCancelledContextKeepsPreviousSnapshot(t *testing.T) {
	pool, err := pgxpool.New(context.Background(),
		"postgres://unused@127.0.0.1:1/unused?connect_timeout=1")
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	s := NewService(pool, WithFreeSetLoader(func(context.Context) ([]string, error) {
		return nil, context.Canceled
	}))
	loadedAt := time.Now().Add(-cacheTTL - time.Second)
	s.list.Store(&cachedList{
		ids: []string{"two-sum-sorted"}, rank: map[string]int{"two-sum-sorted": 0}, loadedAt: loadedAt,
	})
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	if got := s.ItemIDs(ctx); !reflect.DeepEqual(got, []string{"two-sum-sorted"}) {
		t.Fatalf("cancelled refresh item ids = %v, want the prior snapshot", got)
	}
	cached := s.list.Load()
	if cached == nil || !cached.loadedAt.Equal(loadedAt) {
		t.Fatal("cancelled refresh must not replace or renew the prior snapshot")
	}
}

func TestCancelledQueriesDoNotWarn(t *testing.T) {
	pool, err := pgxpool.New(context.Background(),
		"postgres://unused@127.0.0.1:1/unused?connect_timeout=1")
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	s := NewService(pool, WithFreeSetLoader(func(context.Context) ([]string, error) {
		return nil, context.Canceled
	}))
	cancelled, cancel := context.WithCancel(context.Background())
	cancel()
	expired, stop := context.WithDeadline(context.Background(), time.Now().Add(-time.Second))
	defer stop()
	for _, ctx := range []context.Context{cancelled, expired} {
		_ = s.Settings(ctx)
		_ = s.ItemIDs(ctx)
	}
	if strings.Contains(logs.String(), "freeaccess:") {
		t.Fatalf("cancelled or expired reads must not produce Free Access warnings: %s", logs.String())
	}
}

// Readers that find a cache past its TTL share one refresh, and a reader that
// gives up does not cancel it for the rest.
func TestExpiredCachesRefreshOncePerGeneration(t *testing.T) {
	var settingsReads, listReads atomic.Int32
	release := make(chan struct{})
	s := &Service{
		readSettings: func(ctx context.Context) Settings {
			settingsReads.Add(1)
			<-release
			return Settings{Enabled: true, TemplateID: DefaultTemplateID}
		},
		readList: func(ctx context.Context) ([]string, error) {
			listReads.Add(1)
			<-release
			return []string{"two-sum-sorted"}, ctx.Err()
		},
	}
	stale := time.Now().Add(-cacheTTL - time.Second)
	s.settings.Store(&cachedSettings{value: Settings{}, loadedAt: stale})
	s.list.Store(&cachedList{rank: map[string]int{}, loadedAt: stale})

	gaveUp, cancel := context.WithCancel(context.Background())
	var wg sync.WaitGroup
	results := make(chan bool, 16)
	for i := range 16 {
		ctx := context.Background()
		if i == 0 {
			ctx = gaveUp
		}
		wg.Add(1)
		go func() {
			defer wg.Done()
			results <- s.Settings(ctx).Enabled && len(s.ItemIDs(ctx)) == 1
		}()
	}
	time.Sleep(20 * time.Millisecond)
	cancel()
	close(release)
	wg.Wait()
	close(results)
	served := 0
	for ok := range results {
		if ok {
			served++
		}
	}
	if served < 15 {
		t.Fatalf("%d of 15 live readers got the refreshed values", served)
	}
	if n := settingsReads.Load(); n != 1 {
		t.Fatalf("settings reads = %d, want 1", n)
	}
	if n := listReads.Load(); n != 1 {
		t.Fatalf("list reads = %d, want 1", n)
	}
	if c := s.settings.Load(); c == nil || !c.value.Enabled || time.Since(c.loadedAt) > time.Second {
		t.Fatal("the shared refresh was not cached")
	}
}
