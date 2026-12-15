package content

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// Access tiers stamped on every catalog problem: which library it belongs to.
const (
	accessTierFree = "free"
	accessTierPro  = "pro"
)

// accessTierProbe stands in for "any signed-in member" when asking whether the
// free set keeps a placement open. The tier is a property of the item, not of
// the viewer, so it is judged from the Free plan's side.
var accessTierProbe = entitlementkit.ResolveOptions{ProfileID: "access-tier-probe", PlanID: "free"}

// stampAccessTiers marks every problem item "pro" when a premium_content
// paywall covers it and "free" otherwise. An API catalog therefore always says
// which library a problem is in; only the bundled offline catalog lacks the
// field, and the client falls back to its build-time list there alone.
//
// It runs on the private clone before per-viewer gating, so the stamp reads the
// same for a guest, a Free member and a subscriber, and survives the redaction
// that strips a locked item's problem id.
func (h *Handler) stampAccessTiers(ctx context.Context, courses []ContentCourse) {
	if h == nil || h.engine == nil || h.engine.Registry == nil {
		return
	}
	for ci := range courses {
		for ti := range courses[ci].Topics {
			items := courses[ci].Topics[ti].Items
			for ii := range items {
				if items[ii].Kind != problemItemKind {
					continue
				}
				items[ii].AccessTier = accessTierFree
				if h.itemIsPro(ctx, &items[ii]) {
					items[ii].AccessTier = accessTierPro
				}
			}
		}
	}
}

// itemIsPro reports whether the item's problem carries a plain premium_content
// paywall, or is Pro through a course (proCourseWall): the two walls Content
// access edits and every viewer meets. Offer-only paywalls are a purchase, not
// a plan tier, and legacy topic and item rows predate free learning, so
// neither marks the item Pro. A course wall that cannot be judged (snapshot
// unreadable) reads Pro, matching the page, which fails closed on it.
func (h *Handler) itemIsPro(ctx context.Context, item *ContentItem) bool {
	problemID := h.itemProblemID(ctx, item)
	if problemID == "" {
		return false
	}
	if pw, ok := h.engine.Registry.PaywallFor(ctx, "problem", problemID); ok && isPlanPaywall(pw) {
		return true
	}
	return h.proCourseWallApplies(ctx, problemID)
}

// FreeLibraryItemIDs keeps, in their given order, the ids that name a
// published problem placement free to everyone: no paywall row of any kind on
// the problem or the placement, and no Pro course the free set does not lift —
// the rule the public memory-room previews already show rooms by
// (publicPreviewRoomOpen). The public site config publishes the curated free
// set through it, so the list a learner is offered and the paywall that gates
// each problem are one decision rather than two lists that drift (migration
// 330 left five Pro plan steps in the curated set).
//
// ok is false when the catalog or the paywall registry cannot be read: the
// caller then keeps its own list instead of publishing a guess either way.
func (h *Handler) FreeLibraryItemIDs(ctx context.Context, ids []string) ([]string, bool) {
	if h == nil || h.engine == nil || h.engine.Registry == nil {
		return nil, false
	}
	if _, err := h.engine.Registry.Load(ctx); err != nil {
		return nil, false
	}
	snapshot, err := h.publicCatalogSnapshot(ctx)
	if err != nil || snapshot == nil {
		return nil, false
	}
	out := make([]string, 0, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		ref, ok := snapshot.itemByID[id]
		if !ok || ref.Kind != problemItemKind || seen[id] {
			continue
		}
		problemID := snapshot.problemIDByItem[id]
		if problemID == "" || !h.publicPreviewRoomOpen(ctx, id, problemID) {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out, true
}

func isPlanPaywall(pw entitlement.Paywall) bool {
	return pw.RequiredOfferID == "" && pw.RequiredEntitlement == entitlementkit.FlagPremiumContent
}
