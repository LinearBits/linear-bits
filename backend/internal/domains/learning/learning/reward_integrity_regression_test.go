package learning

import (
	"math"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
)

// review_schedule.reps is client-supplied and merged with greatest(), so an
// unbounded value latched forever: it forged learn-review-100 and overflowed
// sum(reps)::int, turning /api/learning/rewards into a permanent 500. Both
// write paths must reject it.
func TestValidateReviewCountersRejectsForgedReps(t *testing.T) {
	for _, tc := range []struct {
		name          string
		reps          int
		intervalDays  int
		wantRejection bool
	}{
		{"ordinary card", 12, 30, false},
		{"at the reps cap", maxReviewReps, 1, false},
		{"negative reps", -1, 1, true},
		{"negative interval", 1, -1, true},
		{"reps just over the cap", maxReviewReps + 1, 1, true},
		{"reps that would overflow int4 when summed", 2_000_000_000, 1, true},
		{"interval over the cap", 1, maxReviewInterval + 1, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			err := validateReviewCounters(tc.reps, tc.intervalDays)
			if tc.wantRejection && err == nil {
				t.Fatalf("reps=%d interval=%d was accepted", tc.reps, tc.intervalDays)
			}
			if !tc.wantRejection && err != nil {
				t.Fatalf("reps=%d interval=%d was rejected: %v", tc.reps, tc.intervalDays, err)
			}
		})
	}
}

// SetEntitlementEngine installs the per-plan quota resolver and the ai_requests
// meter spender on whichever gateway exists at that moment. ConfigureAI builds
// a replacement gateway, and internal/app calls them in exactly that order, so
// without a re-apply both paid entitlements were silently inert.
func TestConfigureAIKeepsEntitlementWiring(t *testing.T) {
	handler := NewHandler(&coachingTestStore{}, coachingTestAuth{})
	handler.applyEntitlementEngine(&entitlement.Engine{})
	handler.ConfigureAI(nil, nil, nil, 20)

	if handler.aiGateway == nil {
		t.Fatal("ConfigureAI left no gateway")
	}
	if handler.aiGateway.limitResolver == nil {
		t.Fatal("ConfigureAI discarded the per-plan AI limit resolver")
	}
	if handler.aiGateway.meterSpender == nil {
		t.Fatal("ConfigureAI discarded the ai_requests meter spender")
	}
}

// runtimeMs arrives on a query string. `runtimeMs+1` wrapped negative at
// math.MaxInt, so SearchInts answered 0 and the slowest submission representable
// reported that it had beaten every other learner.
func TestRuntimeBeatsPctSaturatesInsteadOfOverflowing(t *testing.T) {
	ladder := []int{10, 20, 30, 40, 50}
	for _, tc := range []struct {
		name    string
		runtime int
		want    int
	}{
		{"faster than the whole ladder", 1, 100},
		{"at the slowest rung", 50, 0},
		{"slower than the ladder", 5_000, 0},
		{"absurd value that used to overflow", math.MaxInt, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := runtimeBeatsPct(ladder, tc.runtime); got != tc.want {
				t.Fatalf("runtimeBeatsPct(%d) = %d, want %d", tc.runtime, got, tc.want)
			}
		})
	}
}
