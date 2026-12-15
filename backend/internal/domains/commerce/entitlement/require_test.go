package entitlement

import (
	"context"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestContentAccessResolvedUsesPrecomputedResult(t *testing.T) {
	e := &Engine{Registry: NewRegistry(nil)}
	opts := entitlementkit.ResolveOptions{ProfileID: "p1", PlanID: "free", SubscriptionStatus: "none"}
	res := &entitlementkit.Resolved{
		EffectivePlan: planFree,
		Flags:         map[string]bool{entitlementkit.FlagLearn: true},
		Limits:        map[string]int{},
		Content:       map[string]bool{"item:paid-item": true},
	}
	pw := Paywall{RefType: "item", RefID: "paid-item", RequiredEntitlement: entitlementkit.FlagLearn}
	allowed, hint := ContentAccessResolved(context.Background(), e, opts, res, pw, nil)
	if !allowed {
		t.Fatalf("expected access via flag, hint=%+v", hint)
	}

	locked := Paywall{RefType: "item", RefID: "other", RequiredEntitlement: "missing.flag"}
	allowed, hint = ContentAccessResolved(context.Background(), e, opts, res, locked, nil)
	if allowed || !hint.Locked {
		t.Fatalf("expected locked, allowed=%v hint=%+v", allowed, hint)
	}
}

func TestHasOfferAccessCachedMemoizes(t *testing.T) {
	e := &Engine{}
	cache := map[string]bool{}
	if hasOfferAccessCached(context.Background(), e, "p1", "offer-1", cache) {
		t.Fatal("expected false without purchases")
	}
	if _, ok := cache["offer-1"]; !ok {
		t.Fatal("expected offer lookup to be cached")
	}
	// Second call must hit the cache (still false).
	if hasOfferAccessCached(context.Background(), e, "p1", "offer-1", cache) {
		t.Fatal("cached miss should remain false")
	}
}
