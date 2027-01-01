package entitlement

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// RequireFlagOrUnlock is the shape every gate needs under the token economy: a
// flag is what a subscription grants wholesale, a content grant is what one
// token buys for one thing. A gate that consults only the flag charges a
// learner and then refuses them what they bought — invisible from the client,
// whose optimistic state says the unlock landed.

func unlockEngine() *Engine {
	return NewMemoryEngine(nil, []GrantRule{{
		SourceKind: RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagTimedAssessments,
	}}, map[string]EntitlementDef{
		entitlementkit.FlagTimedAssessments: {Key: entitlementkit.FlagTimedAssessments, Kind: "flag", Active: true},
	})
}

func TestRequireFlagOrUnlockAdmitsTheFlagHolder(t *testing.T) {
	status, _ := RequireFlagOrUnlock(context.Background(), unlockEngine(),
		entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "pro", SubscriptionStatus: "active"},
		entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, "plan-1")
	if status != 0 {
		t.Fatalf("a subscriber was refused: status=%d", status)
	}
}

func TestRequireFlagOrUnlockRefusesWithNeither(t *testing.T) {
	status, _ := RequireFlagOrUnlock(context.Background(), unlockEngine(),
		entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "free"},
		entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, "plan-1")
	if status != http.StatusPaymentRequired {
		t.Fatalf("status=%d, want 402 — an account that neither subscribed nor "+
			"spent must still be asked to", status)
	}
}

func TestRequireFlagOrUnlockIgnoresAnUnnamedTarget(t *testing.T) {
	// A surface with nothing to name cannot have been bought for, so it falls
	// back to the flag alone rather than admitting everyone.
	status, _ := RequireFlagOrUnlock(context.Background(), unlockEngine(),
		entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "free"},
		entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, "   ")
	if status != http.StatusPaymentRequired {
		t.Fatalf("status=%d, want 402 for a blank target", status)
	}
}

func TestRequireFlagOrUnlockAdmitsABypass(t *testing.T) {
	status, _ := RequireFlagOrUnlock(context.Background(), unlockEngine(),
		entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "free", IsAdmin: true},
		entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, "plan-1")
	if status != 0 {
		t.Fatalf("admin refused: status=%d", status)
	}
}

func TestRequireFlagOrUnlockRefusesWithoutAnEngine(t *testing.T) {
	// Fails closed: this guards a paid operation, and not knowing whether
	// someone paid is not evidence that they did.
	status, _ := RequireFlagOrUnlock(context.Background(), nil,
		entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "pro"},
		entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, "plan-1")
	if status != http.StatusPaymentRequired {
		t.Fatalf("status=%d, want 402 with no engine", status)
	}
}

func TestRequireHelpersAnswer503WhenResolveFails(t *testing.T) {
	ctx := context.Background()
	broken := &Engine{}
	opts := entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "pro", SubscriptionStatus: "active"}
	statuses := map[string]int{}
	statuses["Require"], _ = Require(ctx, broken, opts, entitlementkit.FlagTimedAssessments)
	statuses["RequireFlagOrUnlock"], _ = RequireFlagOrUnlock(ctx, broken, opts, entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, "plan-1")
	for name, status := range statuses {
		if status != http.StatusServiceUnavailable {
			t.Errorf("%s status=%d, want 503 on a failed lookup", name, status)
		}
	}
}

func TestRequireHelpersPropagateContextCancellationAndDeadline(t *testing.T) {
	broken := &Engine{}
	opts := entitlementkit.ResolveOptions{ProfileID: "p", PlanID: "pro", SubscriptionStatus: "active"}
	for _, tc := range []struct {
		name       string
		makeCtx    func() (context.Context, context.CancelFunc)
		wantStatus int
	}{
		{
			name: "canceled",
			makeCtx: func() (context.Context, context.CancelFunc) {
				ctx, cancel := context.WithCancel(context.Background())
				cancel()
				return ctx, cancel
			},
			wantStatus: http.StatusRequestTimeout,
		},
		{
			name: "deadline",
			makeCtx: func() (context.Context, context.CancelFunc) {
				return context.WithDeadline(context.Background(), time.Now().Add(-time.Second))
			},
			wantStatus: http.StatusGatewayTimeout,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ctx, cancel := tc.makeCtx()
			defer cancel()
			if status, _ := Require(ctx, broken, opts, entitlementkit.FlagTimedAssessments); status != tc.wantStatus {
				t.Errorf("Require status=%d, want %d", status, tc.wantStatus)
			}
			if status, _ := RequireFlagOrUnlock(ctx, broken, opts, entitlementkit.FlagTimedAssessments, entitlementkit.TokenTargetAssessment, "plan-1"); status != tc.wantStatus {
				t.Errorf("RequireFlagOrUnlock status=%d, want %d", status, tc.wantStatus)
			}
			if status, _ := RequirePaidPlan(ctx, broken, opts); status != tc.wantStatus {
				t.Errorf("RequirePaidPlan status=%d, want %d", status, tc.wantStatus)
			}
		})
	}
}
