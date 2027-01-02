package entitlement

import (
	"context"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// Require is entitlementkit.Require for the engine. A nil engine denies with
// 402, as a nil resolver does.
func Require(ctx context.Context, e *Engine, opts entitlementkit.ResolveOptions, flag string) (int, string) {
	if e == nil {
		return entitlementkit.Require(ctx, nil, opts, flag)
	}
	return entitlementkit.Require(ctx, e, opts, flag)
}

// RequirePaidPlan returns an HTTP error unless opts resolve to the paid plan.
// It is for the paid operations no flag sells on its own (verified credential
// issuance, hosted model insights): the legacy Starter plan, an add-on or a
// grant can hold personalization, and these stay the paid plan's. The message
// of a 402 is the caller's to word. An admin or a dev-unlocked caller passes
// once the lookup answers; a lookup that fails is a 503 for everyone.
func RequirePaidPlan(ctx context.Context, e *Engine, opts entitlementkit.ResolveOptions) (int, string) {
	if e == nil {
		return entitlementkit.Unavailable()
	}
	res, err := e.Resolve(ctx, opts)
	if err != nil {
		return entitlementkit.UnavailableFor(ctx, err)
	}
	if res == nil {
		return entitlementkit.Unavailable()
	}
	if res.EffectivePlan != planPro && !entitlementkit.Bypass(opts) {
		return http.StatusPaymentRequired, "upgrade required"
	}
	return 0, ""
}

// RequireFlagOrUnlock passes when the profile holds the flag OR a live content
// grant covering the named target.
//
// This is the shape every gate needs under the token economy. A flag is what a
// subscription grants wholesale; a grant is what one token buys for one thing.
// A gate that consults only the flag takes a learner's tokens through
// SpendForUnlock and then refuses them the thing they just bought — the single
// worst outcome a metered product can produce, and one the client cannot detect
// because its own optimistic state says the unlock landed.
//
// An empty refID falls back to the flag alone: a surface with nothing to name
// cannot have been bought for.
func RequireFlagOrUnlock(
	ctx context.Context, e *Engine, opts entitlementkit.ResolveOptions, flag, refType, refID string,
) (int, string) {
	if entitlementkit.Bypass(opts) {
		return 0, ""
	}
	if e == nil {
		return http.StatusPaymentRequired, "upgrade required"
	}
	res, err := e.Resolve(ctx, opts)
	if err != nil {
		return entitlementkit.UnavailableFor(ctx, err)
	}
	if res == nil {
		return http.StatusPaymentRequired, "upgrade required"
	}
	if res.HasFlag(flag) {
		return 0, ""
	}
	if refID = strings.TrimSpace(refID); refID != "" && res.HasContent(refType, refID) {
		return 0, ""
	}
	return http.StatusPaymentRequired, "upgrade required"
}

// ContentAccess evaluates a paywall against resolved entitlements.
// Prefer ContentAccessResolved when gating many entities in one request so
// Resolve (and offer lookups) run once instead of per entity.
func ContentAccess(ctx context.Context, e *Engine, opts entitlementkit.ResolveOptions, pw Paywall) (allowed bool, hint entitlementkit.UnlockHint) {
	if entitlementkit.Bypass(opts) {
		return true, entitlementkit.UnlockHint{}
	}
	if e == nil {
		hint = lockedHint(pw)
		hint.MinPlan = MinPlanFor(ctx, e, pw.RequiredEntitlement)
		return false, hint
	}
	res, err := e.Resolve(ctx, opts)
	if err != nil || res == nil {
		hint = lockedHint(pw)
		hint.MinPlan = MinPlanFor(ctx, e, pw.RequiredEntitlement)
		return false, hint
	}
	return ContentAccessResolved(ctx, e, opts, res, pw, nil)
}

// ContentAccessResolved evaluates a paywall using a precomputed Resolve result.
// offerCache is an optional request-scoped map of offerID → HasOfferAccess;
// when non-nil, offer lookups are memoized across calls.
func ContentAccessResolved(
	ctx context.Context,
	e *Engine,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	pw Paywall,
	offerCache map[string]bool,
) (allowed bool, hint entitlementkit.UnlockHint) {
	hint = lockedHint(pw)
	if entitlementkit.Bypass(opts) {
		return true, entitlementkit.UnlockHint{}
	}
	if e == nil || res == nil {
		hint.MinPlan = MinPlanFor(ctx, e, pw.RequiredEntitlement)
		return false, hint
	}
	if pw.RequiredEntitlement != "" && res.HasFlag(pw.RequiredEntitlement) {
		return true, entitlementkit.UnlockHint{}
	}
	// Offer purchases and admin grants land in Content via Resolve.
	if res.HasContent(pw.RefType, pw.RefID) {
		return true, entitlementkit.UnlockHint{}
	}
	if pw.RequiredOfferID != "" && hasOfferAccessCached(ctx, e, opts.ProfileID, pw.RequiredOfferID, offerCache) {
		return true, entitlementkit.UnlockHint{}
	}
	hint.MinPlan = MinPlanFor(ctx, e, pw.RequiredEntitlement)
	return false, hint
}

func lockedHint(pw Paywall) entitlementkit.UnlockHint {
	hint := entitlementkit.UnlockHint{Locked: true, Preview: pw.Preview}
	if pw.RequiredEntitlement != "" {
		hint.RequiredEntitlement = pw.RequiredEntitlement
	}
	if pw.RequiredOfferID != "" {
		hint.RequiredOfferID = pw.RequiredOfferID
	}
	return hint
}

func hasOfferAccessCached(ctx context.Context, e *Engine, profileID, offerID string, cache map[string]bool) bool {
	if cache != nil {
		if v, ok := cache[offerID]; ok {
			return v
		}
	}
	allowed := e != nil && e.HasOfferAccess(ctx, profileID, offerID)
	if cache != nil {
		cache[offerID] = allowed
	}
	return allowed
}

// minPlanFor scans the plan grant rules once per snapshot and key; callers hit
// it for every locked course, topic and item in a catalog response.
//
// The order is the upsell order, not the price order: Starter is a legacy plan
// that is no longer sold, so a feature both paid plans carry names Pro, and
// Starter answers only for a feature nothing else grants.
func (snap *catalogSnapshot) minPlanFor(entitlementKey string) string {
	if cached, ok := snap.minPlan.Load(entitlementKey); ok {
		return cached.(string)
	}
	found := ""
	for _, pid := range []string{planFree, planPro, planStarter} {
		for _, rule := range snap.GrantRules {
			if rule.SourceKind == RuleSourcePlan && rule.SourceID == pid &&
				rule.EntitlementKey == entitlementKey && rule.ContentRefType == "" && rule.ContentRefID == "" {
				found = pid
				break
			}
		}
		if found != "" {
			break
		}
	}
	snap.minPlan.Store(entitlementKey, found)
	return found
}

// MinPlanFor returns the cheapest plan granting entitlementKey, or "" when the
// catalog loaded and no plan grants it.
func MinPlanFor(ctx context.Context, e *Engine, entitlementKey string) string {
	registryAvailable := false
	if e != nil && e.Registry != nil {
		snap, _ := e.Registry.Snapshot(ctx)
		if snap != nil {
			registryAvailable = true
			if pid := snap.minPlanFor(entitlementKey); pid != "" {
				return pid
			}
		}
	}
	entitlementKey = strings.TrimSpace(entitlementKey)
	if plan := entitlementkit.FeatureMinimum(entitlementKey); plan != "" {
		return plan
	}
	switch entitlementKey {
	case entitlementkit.FlagMemorization, entitlementkit.FlagPremiumContent,
		entitlementkit.FlagProblemScenes, entitlementkit.FlagScheduling:
		return planFree
	case entitlementkit.FlagUnlimitedAI,
		entitlementkit.FlagDebugTrace, entitlementkit.FlagCodeExecution,
		entitlementkit.FlagExtraSolutions, entitlementkit.FlagGames,
		entitlementkit.FlagPlans, entitlementkit.FlagPrintablePacks,
		entitlementkit.FlagTimedAssessments, entitlementkit.FlagVideoCreatives,
		entitlementkit.FlagPersonalization, entitlementkit.FlagCompanyLoops,
		entitlementkit.FlagDepthRooms:
		return planPro
	}
	if !registryAvailable {
		return planPro
	}
	// No plan grants it (an offer-only flag, say): naming Free would tell a
	// Free member their own plan opens it. The client shows the offer instead.
	return ""
}

// MonthlyApplyCredits resolves the job_applies allotment for opts.
func MonthlyApplyCredits(ctx context.Context, e *Engine, opts entitlementkit.ResolveOptions) int {
	return e.MonthlyApplyCreditsForProfile(ctx, opts)
}
