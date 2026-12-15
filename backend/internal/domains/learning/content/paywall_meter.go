package content

import (
	"context"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func (h *Handler) freeLearningPolicy(ctx context.Context) bool {
	return h != nil && entitlement.FreeLearningPolicy(ctx, h.engine)
}

// Whether a signed-in account opens a problem for free, or spends a token.
//
// Until migration 240 this was unconditional: any signed-in account opened
// every problem, and the paywall existed only for anonymous visitors. The token
// economy prices a problem at 1 token out of a monthly 1,000 — enough to open
// the entire catalogue twice over — so the bypass had to become a question.
//
// Everything here fails CLOSED when entitlements cannot be resolved and no
// recent successful snapshot is cached. Handing the whole catalogue away for
// the duration of a billing outage is the expensive direction under a token
// meter; a short in-process cache covers a registry blip without unlocking
// every problem.

func (h *Handler) storeResolved(profileID string, res *entitlementkit.Resolved) {
	profileID = strings.TrimSpace(profileID)
	if h == nil || profileID == "" || res == nil {
		return
	}
	h.resolveMu.Lock()
	defer h.resolveMu.Unlock()
	if h.resolveCache == nil {
		h.resolveCache = map[string]resolvedCacheEntry{}
	}
	now := time.Now()
	if _, exists := h.resolveCache[profileID]; !exists && len(h.resolveCache) >= maxResolveCacheEntries {
		evictResolvedLocked(h.resolveCache, now)
	}
	h.resolveCache[profileID] = resolvedCacheEntry{res: res, at: now}
}

// maxResolveCacheEntries caps the per-profile entitlement fallback so every
// account seen since boot does not stay resident.
const maxResolveCacheEntries = 4096

// evictResolvedLocked drops expired snapshots, then the oldest if still full.
func evictResolvedLocked(cache map[string]resolvedCacheEntry, now time.Time) {
	for id, entry := range cache {
		if now.Sub(entry.at) > resolveCacheTTL {
			delete(cache, id)
		}
	}
	if len(cache) < maxResolveCacheEntries {
		return
	}
	oldestID, oldestAt := "", now
	for id, entry := range cache {
		if oldestID == "" || entry.at.Before(oldestAt) {
			oldestID, oldestAt = id, entry.at
		}
	}
	delete(cache, oldestID)
}

func (h *Handler) cachedResolved(profileID string) *entitlementkit.Resolved {
	profileID = strings.TrimSpace(profileID)
	if h == nil || profileID == "" {
		return nil
	}
	h.resolveMu.Lock()
	defer h.resolveMu.Unlock()
	entry, ok := h.resolveCache[profileID]
	if !ok || time.Since(entry.at) > resolveCacheTTL {
		return nil
	}
	return entry.res
}

func (h *Handler) resolveAccount(ctx context.Context, opts entitlementkit.ResolveOptions) *entitlementkit.Resolved {
	if h == nil || h.engine == nil {
		return h.cachedResolved(opts.ProfileID)
	}
	res, err := h.engine.Resolve(ctx, opts)
	if err == nil && res != nil {
		h.storeResolved(opts.ProfileID, res)
		return res
	}
	return h.cachedResolved(opts.ProfileID)
}

// problemMeterActive reports whether opening a problem is charged at all.
//
// Deactivating the problem_unlock row in billing.token_prices is the operator
// kill switch, and the reason this change needs no feature flag of its own:
// one UPDATE returns problems to being free with an account, with no deploy and
// no code path left behind. A process with no price registry wired reads as
// "not metered"; a wired registry that cannot be read (cold start during a
// database outage) reads as metered, so an outage never opens the catalogue.
func (h *Handler) problemMeterActive(ctx context.Context) bool {
	if h == nil || h.engine == nil || h.engine.Registry == nil {
		return false
	}
	price, ok, err := h.engine.Registry.TokenPriceForE(ctx, entitlementkit.TokenActionProblemUnlock)
	if err != nil {
		return true
	}
	if !ok {
		return false
	}
	return price.Cost > 0
}

// accountHoldsProblem reports whether a SIGNED-IN viewer may open this problem
// without spending a token. Callers must have established that the viewer is
// signed in; anonymous visitors keep the guest rules and never reach here.
func (h *Handler) accountHoldsProblem(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	offerCache map[string]bool,
	problemID string,
) bool {
	if entitlementkit.Bypass(opts) {
		return true
	}
	// Resolution failed and no recent snapshot is cached. Do not unlock the
	// catalogue for the duration of a billing outage.
	if res == nil {
		return false
	}
	problemID = strings.TrimSpace(problemID)
	// An item with no problem behind it cannot be charged for: we would be
	// billing a target we cannot name, and the unlock could never be spent.
	if problemID == "" {
		return true
	}
	if res.HasContent(entitlementkit.TokenTargetProblem, problemID) {
		return true
	}
	if h.engine != nil && h.engine.Registry != nil {
		if pw, ok := h.engine.Registry.PaywallFor(ctx, "problem", problemID); ok {
			if isStandaloneOfferWall(pw) {
				if !h.offerRowHeld(ctx, opts, res, offerCache, pw) {
					return false
				}
			} else if pw.RequiredOfferID == "" {
				if !res.HasContent(pw.RefType, pw.RefID) &&
					(pw.RequiredEntitlement == "" || !res.HasFlag(pw.RequiredEntitlement)) {
					return false
				}
			}
		}
		// A Pro course has no problem-level row; without this a signed-in
		// Free member opened every problem in it while only guests met the
		// wall. Unknown (snapshot unreadable) is not held: fail closed.
		if cpw, walled, known := h.proCourseWall(ctx, problemID); !known ||
			(walled && !res.HasFlag(cpw.RequiredEntitlement)) {
			return false
		}
	}
	// An unlimited token meter waives token charges, not an explicit content
	// entitlement. Starter keeps unlimited runs on free problems but must not
	// cross a Pro problem paywall through that unrelated allowance.
	if res.MeterLimit(entitlementkit.MeterLearnTokens) == entitlementkit.Unlimited ||
		res.HasFlag(entitlementkit.FlagPremiumContent) {
		return true
	}
	return !h.problemMeterActive(ctx)
}

// accountHoldsItem is accountHoldsProblem keyed by catalog item.
func (h *Handler) accountHoldsItem(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	offerCache map[string]bool,
	item *ContentItem,
) bool {
	problemID := ""
	if item != nil && item.ProblemID != nil {
		problemID = *item.ProblemID
	}
	return h.accountHoldsProblem(ctx, opts, res, offerCache, problemID)
}
