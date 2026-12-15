package content

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// proCourseWall is the one rule for "Pro through a course" (Billing Catalog →
// Content access), shared by the problem page, catalog cards, batch probes,
// the run token, access tiers and the admin view:
//
//   - a problem is walled when ANY of its placements sits in a course with a
//     plan paywall (an entitlement wall that names no offer);
//   - unless the problem is in the curated free set on any placement, which
//     keeps every placement open (freeSetPracticeable checks the siblings).
//     The set is judged from a signed-in member's side for every viewer, so a
//     guest and a Free member see the same free problems.
//
// The decision is per problem, never per card, so a problem placed in a Pro
// course and a free course reads the same everywhere.
//
// known=false means course paywalls exist but the catalog snapshot that maps
// placements to courses could not be read. Callers fail CLOSED on it: the
// returned paywall is a non-preview premium_content wall, so only an entitled
// viewer passes.
func (h *Handler) proCourseWall(ctx context.Context, problemID string) (pw entitlement.Paywall, walled, known bool) {
	if h == nil || h.engine == nil || h.engine.Registry == nil {
		return entitlement.Paywall{}, false, true
	}
	reg := h.engine.Registry
	if !reg.HasPaywallRefType(ctx, "course") {
		return entitlement.Paywall{}, false, true
	}
	problemID = strings.TrimSpace(problemID)
	if problemID == "" {
		return entitlement.Paywall{}, false, true
	}
	snap, ok := h.loadCatalogSnapshot(ctx)
	if !ok || snap == nil {
		return entitlement.Paywall{
			RefType: "course", RequiredEntitlement: entitlementkit.FlagPremiumContent,
		}, false, false
	}
	placements := snap.itemsByProblem[problemID]
	var wall entitlement.Paywall
	for _, itemID := range placements {
		courseID := snap.courseByItem[itemID]
		if courseID == "" {
			continue
		}
		if cpw, ok := reg.PaywallFor(ctx, "course", courseID); ok && isEntitlementWall(cpw) {
			wall, walled = cpw, true
			break
		}
	}
	// The free-set lookups run only for a walled problem: every catalog
	// card asks this, and most problems sit in no Pro course.
	if !walled {
		return entitlement.Paywall{}, false, true
	}
	for _, itemID := range placements {
		if h.freeSetPracticeable(ctx, accessTierProbe, itemID, snap) {
			return entitlement.Paywall{}, false, true
		}
	}
	return wall, true, true
}

// proCourseWallApplies is proCourseWall for callers that only need to know
// whether to evaluate it: walled, or unknown and therefore failing closed.
func (h *Handler) proCourseWallApplies(ctx context.Context, problemID string) bool {
	_, walled, known := h.proCourseWall(ctx, problemID)
	return walled || !known
}

// problemPlanWalls lists the problem-level walls the page and the write paths
// judge: the problem's own billing.paywalls row, then the Pro-course wall.
//
// A member who holds an offer that sells the problem (heldProblemOffer) goes
// through the Pro-course wall, as on the catalog card: a held offer on the
// problem's own row decides alone, and a held legacy item offer leaves only
// the problem's own row, if any, to judge.
func (h *Handler) problemPlanWalls(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	offerCache map[string]bool,
	problemID string,
) []entitlement.Paywall {
	if h == nil || h.engine == nil || h.engine.Registry == nil {
		return nil
	}
	var walls []entitlement.Paywall
	if pw, ok := h.engine.Registry.PaywallFor(ctx, "problem", problemID); ok {
		if h.offerRowHeld(ctx, opts, res, offerCache, pw) {
			return nil
		}
		walls = append(walls, pw)
	}
	if h.heldProblemOffer(ctx, opts, res, offerCache, problemID) {
		return walls
	}
	if cpw, walled, known := h.proCourseWall(ctx, problemID); walled || !known {
		walls = append(walls, cpw)
	}
	return walls
}

// ProblemPlanWalledForProfile reports whether a plan must open this problem for
// p: its own entitlement row or a Pro course, judged as the page judges them.
// A problem-scoped token unlock clears every wall once held
// (accountHoldsProblem), so the token spend asks this before it debits: a
// problem only a plan opens is not for sale for tokens.
func (h *Handler) ProblemPlanWalledForProfile(ctx context.Context, p *identitykit.Profile, problemID string) bool {
	if h == nil || h.engine == nil || h.engine.Registry == nil {
		return false
	}
	opts := resolveOpts(p)
	if entitlementkit.Bypass(opts) {
		return false
	}
	canonicalID, _ := h.canonicalProblemRef(ctx, problemID)
	if canonicalID == "" {
		return false
	}
	res := h.resolveAccount(ctx, opts)
	offerCache := map[string]bool{}
	for _, pw := range h.problemPlanWalls(ctx, opts, res, offerCache, canonicalID) {
		if !isEntitlementWall(pw) && !isStandaloneOfferWall(pw) {
			continue
		}
		if allowed, _ := entitlement.ContentAccessResolved(ctx, h.engine, opts, res, pw, offerCache); !allowed {
			return true
		}
	}
	return false
}

// isStandaloneOfferWall reports whether pw sells content strictly through an
// offer purchase (with no plan entitlement fallback).
func isStandaloneOfferWall(pw entitlement.Paywall) bool {
	return pw.RequiredEntitlement == "" && pw.RequiredOfferID != ""
}

// heldProblemOffer reports whether a signed-in viewer holds an offer that sells
// this problem: the offer on its own row, or the offer on a legacy item row of
// any of its placements. Either is a purchase of the problem, so it carries
// the buyer through the Pro-course wall on the card, the page and the write
// paths alike. Guests hold nothing, so item rows still wall them.
func (h *Handler) heldProblemOffer(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	offerCache map[string]bool,
	problemID string,
) bool {
	if h == nil || h.engine == nil || h.engine.Registry == nil || opts.ProfileID == "" {
		return false
	}
	problemID = strings.TrimSpace(problemID)
	if problemID == "" {
		return false
	}
	reg := h.engine.Registry
	if pw, ok := reg.PaywallFor(ctx, "problem", problemID); ok && h.offerRowHeld(ctx, opts, res, offerCache, pw) {
		return true
	}
	snap, ok := h.loadCatalogSnapshot(ctx)
	if !ok || snap == nil {
		return false
	}
	for _, itemID := range snap.itemsByProblem[problemID] {
		if pw, ok := reg.PaywallFor(ctx, "item", itemID); ok && h.offerRowHeld(ctx, opts, res, offerCache, pw) {
			return true
		}
	}
	return false
}

// offerRowHeld reports whether pw names an offer the signed-in viewer holds.
func (h *Handler) offerRowHeld(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	offerCache map[string]bool,
	pw entitlement.Paywall,
) bool {
	if pw.RequiredOfferID == "" || opts.ProfileID == "" {
		return false
	}
	held, _ := entitlement.ContentAccessResolved(ctx, h.engine, opts, res, pw, offerCache)
	return held
}

// isEntitlementWall is a paywall a plan satisfies: it requires an entitlement
// and names no offer. Offer walls are purchases with their own checks.
func isEntitlementWall(pw entitlement.Paywall) bool {
	return pw.RequiredOfferID == "" && pw.RequiredEntitlement != ""
}

// itemProblemID names the problem behind a catalog item. Batch probes carry
// only an id and kind, so the snapshot fills in when the item does not.
func (h *Handler) itemProblemID(ctx context.Context, item *ContentItem) string {
	if item == nil {
		return ""
	}
	if item.ProblemID != nil && strings.TrimSpace(*item.ProblemID) != "" {
		return strings.TrimSpace(*item.ProblemID)
	}
	snap, ok := h.loadCatalogSnapshot(ctx)
	if !ok || snap == nil {
		return ""
	}
	return snap.problemIDByItem[item.ID]
}
