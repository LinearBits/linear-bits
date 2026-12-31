package content

import (
	"context"
	"strconv"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// The problem meter decides whether the entire catalogue is open. Every one of
// these cases is a way to answer "does this account owe a token?" wrongly, and
// the expensive direction is always the same: answering "yes" when we do not
// know darkens the library for a paying, signed-in learner.

func TestResolveAccountReusesRecentSnapshot(t *testing.T) {
	h := &Handler{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1"}
	cached := &entitlementkit.Resolved{
		Limits: map[string]int{entitlementkit.MeterLearnTokens: entitlementkit.Unlimited},
	}
	h.storeResolved(opts.ProfileID, cached)
	got := h.resolveAccount(context.Background(), opts)
	if got != cached {
		t.Fatal("a recent successful resolve must be reused when the engine is missing")
	}
	if !h.accountHoldsProblem(context.Background(), opts, got, nil, "two-sum") {
		t.Fatal("cached unlimited access must still hold the problem")
	}
}

func TestAccountHoldsProblemFailsOpenWithoutEngine(t *testing.T) {
	h := &Handler{}
	res := &entitlementkit.Resolved{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("no engine means no price row can be read, which must read as 'not metered', not as 'locked'")
	}
}

func TestAccountHoldsProblemOpensForUnlimitedMeter(t *testing.T) {
	h := &Handler{}
	res := &entitlementkit.Resolved{
		Limits: map[string]int{entitlementkit.MeterLearnTokens: entitlementkit.Unlimited},
	}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("an unlimited token meter IS the subscription under this model; it must never be charged")
	}
}

func TestAccountHoldsProblemOpensForPremiumContentFlag(t *testing.T) {
	h := &Handler{}
	res := &entitlementkit.Resolved{Flags: map[string]bool{entitlementkit.FlagPremiumContent: true}}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("grants that predate the wallet must keep working")
	}
}

func TestAccountHoldsProblemOpensOnTokenGrant(t *testing.T) {
	h := &Handler{}
	// Content is keyed "refType:refID" — the same shape SpendForUnlock's grant
	// row resolves into.
	res := &entitlementkit.Resolved{
		Content: map[string]bool{entitlementkit.TokenTargetProblem + ":two-sum": true},
	}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("the token that was spent on this problem must open it")
	}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, " two-sum ") {
		t.Fatal("a padded id must resolve to the same grant; the client is not required to trim")
	}
}

func TestAccountHoldsProblemOpensWhenTargetIsUnnameable(t *testing.T) {
	h := &Handler{}
	res := &entitlementkit.Resolved{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "") {
		t.Fatal("an item with no problem behind it cannot be billed: the unlock would name " +
			"a target that does not exist, so the learner could never buy their way in")
	}
}

func TestAccountHoldsProblemOpensForBypass(t *testing.T) {
	h := &Handler{}
	res := &entitlementkit.Resolved{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", IsAdmin: true}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("admins bypass every gate, including this one")
	}
}

func TestProblemMeterInactiveWithoutEngine(t *testing.T) {
	if (&Handler{}).problemMeterActive(context.Background()) {
		t.Fatal("an unreadable price catalog must read as 'problems are not metered'")
	}
}

// Everything above runs with a nil engine, which is the fail-open half. These
// run with a REAL engine and an ACTIVE problem_unlock price — the only state in
// which accountHoldsProblem has ever returned false, and therefore the only
// state in which the whole economy actually charges for anything.

func meteredHandler() *Handler {
	return &Handler{engine: entitlement.NewMemoryEngineWithTokenPrices(
		[]entitlement.GrantRule{{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.FlagPremiumContent,
		}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent: {
				Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true,
			},
		},
		[]entitlement.TokenPrice{{
			ActionKey:  entitlementkit.TokenActionProblemUnlock,
			TargetKind: entitlementkit.TokenTargetProblem,
			Cost:       1, DisplayName: "Open a problem",
		}},
	)}
}

func TestProblemMeterActiveWithAPricedUnlock(t *testing.T) {
	if !meteredHandler().problemMeterActive(context.Background()) {
		t.Fatal("an active problem_unlock price means problems are metered; " +
			"reading it as unmetered makes the whole economy free")
	}
}

func TestAccountHoldsProblemChargesAnUnentitledAccount(t *testing.T) {
	// THE closed direction. Without this, the gate has only ever been observed
	// saying yes, and a regression that made it always say yes would be silent.
	h := meteredHandler()
	res := &entitlementkit.Resolved{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: "free"}
	if h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("a free account with no grant opened a metered problem for nothing")
	}
}

func TestAccountHoldsProblemStillOpensWhatWasPaidFor(t *testing.T) {
	h := meteredHandler()
	res := &entitlementkit.Resolved{
		Content: map[string]bool{entitlementkit.TokenTargetProblem + ":two-sum": true},
	}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: "free"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("the token that was spent on this problem did not open it")
	}
	// And only that problem: one token is one problem, not the catalogue.
	if h.accountHoldsProblem(context.Background(), opts, res, nil, "three-sum") {
		t.Fatal("a grant for one problem opened a different one")
	}
}

func TestAccountHoldsProblemNeverChargesAnUnlimitedPlan(t *testing.T) {
	h := meteredHandler()
	res := &entitlementkit.Resolved{
		Limits: map[string]int{entitlementkit.MeterLearnTokens: entitlementkit.Unlimited},
	}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: "pro"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("a subscriber was asked to spend a token they do not have a budget for")
	}
}

func TestAccountHoldsProblemOpensEverythingOnceThePriceIsDeactivated(t *testing.T) {
	// The kill switch, exercised: an engine that prices nothing is what an
	// operator leaves behind after deactivating the row, and problems must go
	// straight back to free with an account.
	h := &Handler{engine: entitlement.NewMemoryEngine(nil, nil, nil)}
	res := &entitlementkit.Resolved{}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: "free"}
	if !h.accountHoldsProblem(context.Background(), opts, res, nil, "two-sum") {
		t.Fatal("with no price row the problem must open; the kill switch is " +
			"documented as needing no deploy and this is the only thing that proves it")
	}
}

func TestStoreResolvedKeepsTheFallbackCacheBounded(t *testing.T) {
	h := &Handler{}
	res := &entitlementkit.Resolved{EffectivePlan: "free"}
	for i := range maxResolveCacheEntries {
		h.storeResolved("profile-"+strconv.Itoa(i), res)
	}
	h.resolveMu.Lock()
	h.resolveCache["profile-0"] = resolvedCacheEntry{res: res, at: time.Now().Add(-time.Hour)}
	h.resolveMu.Unlock()

	h.storeResolved("profile-new", res)
	h.resolveMu.Lock()
	defer h.resolveMu.Unlock()
	if len(h.resolveCache) != maxResolveCacheEntries {
		t.Fatalf("cache size = %d, want %d", len(h.resolveCache), maxResolveCacheEntries)
	}
	if _, ok := h.resolveCache["profile-0"]; ok {
		t.Fatal("expired entry survived eviction")
	}
}

func TestAccountHoldsProblemEnforcesLockedPaywall(t *testing.T) {
	engine := entitlement.NewMemoryEngine([]entitlement.Paywall{
		{
			RefType: "problem",
			RefID:   "locked-prob",
		},
	}, nil, nil)
	h := &Handler{engine: engine}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: "free"}
	res := &entitlementkit.Resolved{EffectivePlan: "free"}

	if h.accountHoldsProblem(context.Background(), opts, res, nil, "locked-prob") {
		t.Fatal("locked paywall was bypassed when no content grant could satisfy it")
	}
}

func TestAccountHoldsProblemEnforcesDualPlanAndOfferPaywall(t *testing.T) {
	engine := entitlement.NewMemoryEngine(
		[]entitlement.Paywall{{
			RefType:             "problem",
			RefID:               "dual-prob",
			RequiredEntitlement: entitlementkit.FlagPremiumContent,
			RequiredOfferID:     "offer-bundle-1",
		}},
		nil,
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
		},
	)
	h := &Handler{engine: engine}
	opts := entitlementkit.ResolveOptions{ProfileID: "profile-1", PlanID: "free"}
	res := &entitlementkit.Resolved{EffectivePlan: "free"}
	if h.accountHoldsProblem(context.Background(), opts, res, map[string]bool{}, "dual-prob") {
		t.Fatal("dual plan+offer paywall must deny viewer holding neither plan nor offer")
	}
	entitled := &entitlementkit.Resolved{
		EffectivePlan: "pro",
		Flags:         map[string]bool{entitlementkit.FlagPremiumContent: true},
	}
	if !h.accountHoldsProblem(context.Background(), opts, entitled, map[string]bool{}, "dual-prob") {
		t.Fatal("dual plan+offer paywall must allow viewer holding the required entitlement")
	}
	offerCache := map[string]bool{"offer-bundle-1": true}
	if !h.accountHoldsProblem(context.Background(), opts, res, offerCache, "dual-prob") {
		t.Fatal("dual plan+offer paywall must allow viewer holding the required offer")
	}
}
