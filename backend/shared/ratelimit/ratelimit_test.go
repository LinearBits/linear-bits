package ratelimit

import (
	"fmt"
	"strconv"
	"testing"
	"time"
)

func TestKeyedEnforcesBurstAndLRUBound(t *testing.T) {
	t.Parallel()
	l := NewKeyedWithMaxEntries(2, time.Minute, 3)
	if !l.Allow("a") {
		t.Fatal("expected first request allowed")
	}
	if !l.Allow("a") {
		t.Fatal("expected second request allowed")
	}
	if l.Allow("a") {
		t.Fatal("expected third request denied")
	}
	for i := range 5 {
		_ = l.Allow(fmt.Sprintf("k-%d", i))
	}
	if l.Len() != 3 {
		t.Fatalf("Len() = %d, want 3", l.Len())
	}
}

func TestKeyedAllowOrOverflow(t *testing.T) {
	t.Parallel()
	l := NewKeyedWithMaxEntries(1, time.Minute, 2)
	overflowCalls := 0
	overflow := func() bool {
		overflowCalls++
		return false
	}
	if !l.AllowOrOverflow("a", overflow) || !l.AllowOrOverflow("b", overflow) {
		t.Fatal("expected initial keys allowed")
	}
	if l.AllowOrOverflow("c", overflow) {
		t.Fatal("expected unseen key routed to overflow")
	}
	if overflowCalls != 1 || l.Len() != 2 {
		t.Fatalf("overflowCalls=%d len=%d, want 1/2", overflowCalls, l.Len())
	}
	// Existing key still resolves directly without calling overflow.
	if l.AllowOrOverflow("a", overflow) {
		t.Fatal("expected exhausted existing key denied")
	}
	if overflowCalls != 1 {
		t.Fatalf("overflowCalls=%d, want 1", overflowCalls)
	}
}

func TestTableForgetsTheLeastRecentlyUsedKey(t *testing.T) {
	table := NewTable[int](2)
	create := func(v int) func() int { return func() int { return v } }
	table.Get("a", create(1))
	table.Get("b", create(2))
	table.Get("a", create(0))
	table.Get("c", create(3))
	if table.Len() != 2 {
		t.Fatalf("Len = %d, want 2", table.Len())
	}
	if got := table.Get("a", create(9)); got != 1 {
		t.Fatalf("a = %d, want the kept 1", got)
	}
	if got := table.Get("b", create(9)); got != 9 {
		t.Fatalf("b = %d, want it forgotten and created again", got)
	}
}

func TestKeyedGivesEveryNewKeyItsOwnBudgetWhenFull(t *testing.T) {
	limiter := NewKeyed(1, time.Hour)
	for i := range keyedMaxEntries {
		limiter.Allow("flood-" + strconv.Itoa(i))
	}
	for _, key := range []string{"first", "second"} {
		if !limiter.Allow(key) {
			t.Fatalf("%s was refused its first request by other keys' traffic", key)
		}
		if limiter.Allow(key) {
			t.Fatalf("%s got two requests from a budget of one", key)
		}
	}
	if limiter.Len() != keyedMaxEntries {
		t.Fatalf("Len = %d, want the %d cap", limiter.Len(), keyedMaxEntries)
	}
}
