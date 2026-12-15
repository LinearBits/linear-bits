package admin

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// stubFreeLibrary plays content.Handler: it drops the ids the paywall locks.
type stubFreeLibrary struct {
	locked map[string]bool
	down   bool
}

func (s stubFreeLibrary) FreeLibraryItemIDs(_ context.Context, ids []string) ([]string, bool) {
	if s.down {
		return nil, false
	}
	out := []string{}
	for _, id := range ids {
		if !s.locked[id] {
			out = append(out, id)
		}
	}
	return out, true
}

func TestPublicFreeItemIDsDropsLockedStepsAndRestatesTheGuestWindow(t *testing.T) {
	authored := database.CanonicalFreePracticeItemIDs()
	lockedSteps := map[string]bool{
		authored[9]:  true,
		authored[12]: true,
		authored[15]: true,
		authored[21]: true,
		authored[22]: true,
	}
	const guestTasteWindow = 10
	ids, window := publicFreeItemIDs(context.Background(), authored, guestTasteWindow,
		stubFreeLibrary{locked: lockedSteps})
	if len(ids) != len(authored)-len(lockedSteps) {
		t.Fatalf("published %d ids, want the %d free plan steps", len(ids), len(authored)-len(lockedSteps))
	}
	for _, id := range ids {
		if lockedSteps[id] {
			t.Fatalf("locked step %s published as free", id)
		}
	}
	// Authored order survives: the plan's reading order and guest window.
	for i := 1; i < len(ids); i++ {
		if slices.Index(authored, ids[i-1]) > slices.Index(authored, ids[i]) {
			t.Fatalf("published order %v broke authored order", ids)
		}
	}
	// authored[9] is the tenth authored step, so nine of the first ten survive;
	// the public window must name those nine and not pull the eleventh step
	// into it.
	if window != 9 {
		t.Fatalf("guest window = %d, want 9", window)
	}
	if slices.Contains(ids[:window], authored[guestTasteWindow]) {
		t.Fatalf("guest window %v grew past the authored first ten", ids[:window])
	}
}

// coldFreeLibrary plays content.Handler while the catalog snapshot rebuilds:
// it answers only when the caller gives up (publicCatalogSnapshot returns the
// context's error and lets the build finish detached).
type coldFreeLibrary struct{}

func (coldFreeLibrary) FreeLibraryItemIDs(ctx context.Context, _ []string) ([]string, bool) {
	<-ctx.Done()
	return nil, false
}

// The boot config must not wait out a catalog rebuild: unbounded, a slow
// build held /api/config/site to the 10s API deadline and answered 503.
func TestPublicFreeItemIDsDoesNotWaitOutACatalogRebuild(t *testing.T) {
	previous := freeLibraryLookupTimeout
	freeLibraryLookupTimeout = 20 * time.Millisecond
	t.Cleanup(func() { freeLibraryLookupTimeout = previous })

	authored := database.CanonicalFreePracticeItemIDs()
	type result struct {
		ids    []string
		window int
	}
	done := make(chan result, 1)
	go func() {
		ids, window := publicFreeItemIDs(context.Background(), authored, 10, coldFreeLibrary{})
		done <- result{ids, window}
	}()
	select {
	case got := <-done:
		if !slices.Equal(got.ids, authored) || got.window != 10 {
			t.Fatalf("ids=%v window=%d, want the authored list while the catalog rebuilds", got.ids, got.window)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("the public free set waited on the catalog rebuild past its bound")
	}
}

func TestPublicFreeItemIDsKeepsTheAuthoredListWhenThePaywallIsUnreadable(t *testing.T) {
	authored := database.CanonicalFreePracticeItemIDs()
	for name, filter := range map[string]FreeLibraryFilter{
		"unwired":    nil,
		"unreadable": stubFreeLibrary{down: true},
	} {
		ids, window := publicFreeItemIDs(context.Background(), authored, 10, filter)
		if !slices.Equal(ids, authored) || window != 10 {
			t.Fatalf("%s: ids=%v window=%d, want the authored list unchanged", name, ids, window)
		}
	}
	ids, window := publicFreeItemIDs(context.Background(), authored, 10, stubFreeLibrary{locked: map[string]bool{
		authored[0]: true, authored[1]: true,
	}})
	if ids == nil || window != 8 {
		t.Fatalf("ids=%v window=%d", ids, window)
	}
}
