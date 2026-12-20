package ratelimit

import (
	"strconv"
	"testing"
	"time"
)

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
