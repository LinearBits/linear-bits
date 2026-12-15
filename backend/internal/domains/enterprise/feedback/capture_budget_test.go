package feedback

import (
	"testing"
	"time"
)

func TestCaptureBudgetAllowsTheBurstThenRefuses(t *testing.T) {
	t.Parallel()
	b := newCaptureBudget(3, time.Hour)
	base := time.Date(2026, 8, 25, 9, 0, 0, 0, time.UTC)
	b.now = func() time.Time { return base }

	for i := range 3 {
		if !b.allow("203.0.113.7") {
			t.Fatalf("capture %d refused inside the budget", i+1)
		}
	}
	if b.allow("203.0.113.7") {
		t.Fatal("a fourth capture in the same instant was allowed")
	}
}

// One noisy client must not spend anybody else's allowance.
func TestCaptureBudgetIsPerClient(t *testing.T) {
	t.Parallel()
	b := newCaptureBudget(1, time.Hour)
	base := time.Date(2026, 8, 25, 9, 0, 0, 0, time.UTC)
	b.now = func() time.Time { return base }

	if !b.allow("198.51.100.1") || b.allow("198.51.100.1") {
		t.Fatal("first client's budget did not behave")
	}
	if !b.allow("198.51.100.2") {
		t.Fatal("a second client was refused on the first one's spending")
	}
}

func TestCaptureBudgetRefillsOverTime(t *testing.T) {
	t.Parallel()
	b := newCaptureBudget(2, time.Hour)
	base := time.Date(2026, 8, 25, 9, 0, 0, 0, time.UTC)
	at := base
	b.now = func() time.Time { return at }

	for i, want := range []bool{true, true, false} {
		if got := b.allow("203.0.113.9"); got != want {
			t.Fatalf("burst request %d: allow=%v, want %v", i+1, got, want)
		}
	}
	at = base.Add(31 * time.Minute) // one token at 2/hour
	if !b.allow("203.0.113.9") {
		t.Fatal("the budget never refilled")
	}
}

// An unresolvable address is shared by every request that has one, so keying on
// it would let a single caller exhaust the allowance for all of them.
func TestCaptureBudgetIgnoresAnUnknownClient(t *testing.T) {
	t.Parallel()
	b := newCaptureBudget(1, time.Hour)
	for i := range 5 {
		if !b.allow("") {
			t.Fatalf("call %d with no client address was refused", i+1)
		}
	}
}

// A handler built without a budget must not silently start refusing captures.
func TestNilCaptureBudgetAllows(t *testing.T) {
	t.Parallel()
	var b *captureBudget
	if !b.allow("203.0.113.1") {
		t.Fatal("a nil budget refused a capture")
	}
}

// Idle clients are forgotten so the map cannot grow with every IP that has ever
// attached a screenshot.
func TestCaptureBudgetForgetsIdleClients(t *testing.T) {
	t.Parallel()
	b := newCaptureBudget(5, time.Hour)
	base := time.Date(2026, 8, 25, 9, 0, 0, 0, time.UTC)
	at := base
	b.now = func() time.Time { return at }

	b.allow("203.0.113.20")
	if len(b.entries) != 1 {
		t.Fatalf("entries=%d want 1", len(b.entries))
	}
	at = base.Add(3 * time.Hour)
	b.allow("203.0.113.21")
	if _, still := b.entries["203.0.113.20"]; still {
		t.Fatal("an idle client was kept after the TTL")
	}
}

// An address-rotating flood must not grow the table past its cap: once full,
// unseen addresses share one overflow bucket instead of each getting an entry.
func TestCaptureBudgetCapsDistinctClients(t *testing.T) {
	t.Parallel()
	b := newCaptureBudget(2, time.Hour)
	b.maxEntries = 3
	base := time.Date(2026, 8, 25, 9, 0, 0, 0, time.UTC)
	b.now = func() time.Time { return base }

	for i := range 3 {
		if !b.allow("198.51.100." + string(rune('1'+i))) {
			t.Fatalf("client %d refused inside its own budget", i+1)
		}
	}
	allowed := 0
	for i := range 10 {
		if b.allow("203.0.113." + string(rune('a'+i))) {
			allowed++
		}
	}
	if len(b.entries) != 3 {
		t.Fatalf("entries=%d want the cap of 3", len(b.entries))
	}
	if allowed != 2 {
		t.Fatalf("overflow allowed %d captures, want the shared burst of 2", allowed)
	}
}
