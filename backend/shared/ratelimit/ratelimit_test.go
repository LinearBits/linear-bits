package ratelimit

import (
	"fmt"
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
