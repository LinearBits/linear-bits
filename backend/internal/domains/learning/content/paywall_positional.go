package content

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// freeProblemsPerTopic is how many problem-kind items in each catalog topic
// stay free, in authored order, before the positional premium_content gate
// applies. Reading/quiz items are never position-locked.
const freeProblemsPerTopic = 1

const problemItemKind = "problem"

// FreeSet is the curated guest-practice list, satisfied by *freeaccess.Service.
//
// It replaces the positional "first N problems per topic" rule with an authored
// allowlist for guests. Signed-in accounts bypass problem paywalls. Production and
// unclassified runtimes fail closed when the policy is unavailable; only an
// explicitly marked local/development runtime may use the legacy positional
// fallback.
type FreeSet interface {
	// Active reports whether the curated list should be enforced right now. It
	// is false when the feature is off, unconfigured, or the list is empty.
	Active(ctx context.Context) bool
	// Rank is the item's 0-based position in the curated list, or -1 when the
	// item is not curated. Membership only — it ignores Active.
	Rank(ctx context.Context, itemID string) int
	// GuestPracticeable reports whether an ANONYMOUS visitor may practise this
	// item (curated AND inside the leading taste window).
	GuestPracticeable(ctx context.Context, itemID string) bool
	// RuleFree reports whether a category rule frees an item in this course at
	// this difficulty — "every Easy problem", "the whole System Design
	// chapter". Unioned with curated membership, never subtractive.
	RuleFree(ctx context.Context, courseID, difficulty string) bool
	// RulesExtendToGuests reports whether rule matches are practiceable while
	// signed out. Normally false: rules describe what a free ACCOUNT gets.
	RulesExtendToGuests(ctx context.Context) bool
}

// SetFreeSet installs the curated free-practice list.
func (h *Handler) SetFreeSet(set FreeSet) {
	h.freeSet = set
}

// freeSetActive reports whether the curated list governs this request.
func (h *Handler) freeSetActive(ctx context.Context) bool {
	return h.freeSet != nil && h.freeSet.Active(ctx)
}

// freeSetPracticeable reports whether this viewer may PRACTISE the item under
// the curated list.
//
// Guests are held to the leading taste window. Signed-in problem access is
// granted before this helper; the account branch retains curated membership
// semantics for callers evaluating the list itself.
//
// Placements fan out the same way the positional rule takes the MINIMUM rank
// across placements: a problem reachable through ANY curated placement is
// practiceable, so a catalog card agrees with GET /api/content/problems/{id}.
//
// Category RULES are checked alongside curated membership at every placement.
// They need the snapshot (course id and difficulty live there), so a snapshot
// load failure narrows the free tier to the curated list rather than widening
// it — the same fail direction the rest of this file takes.
func (h *Handler) freeSetPracticeable(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	itemID string,
	snap *catalogSnapshot,
) bool {
	if !h.freeSetActive(ctx) {
		return false
	}
	guest := opts.ProfileID == ""
	if guest && h.freeSet.GuestPracticeable(ctx, itemID) {
		return true
	}
	if !guest && h.freeSet.Rank(ctx, itemID) >= 0 {
		return true
	}
	if h.ruleFreeItem(ctx, guest, itemID, snap) {
		return true
	}
	if snap == nil {
		return false
	}
	problemID, linked := snap.problemIDByItem[itemID]
	if !linked {
		return false
	}
	for _, sibling := range snap.itemsByProblem[problemID] {
		if sibling == itemID {
			continue
		}
		if guest && h.freeSet.GuestPracticeable(ctx, sibling) {
			return true
		}
		if !guest && h.freeSet.Rank(ctx, sibling) >= 0 {
			return true
		}
		if h.ruleFreeItem(ctx, guest, sibling, snap) {
			return true
		}
	}
	return false
}

// explicitStarterPracticeable preserves only the authored first entry while a
// non-nil free-set service is temporarily inactive. It never derives access
// from topic position, and an unavailable/empty list therefore opens nothing.
func (h *Handler) explicitStarterPracticeable(
	ctx context.Context,
	itemID string,
	snap *catalogSnapshot,
) bool {
	if h.freeSet == nil {
		return false
	}
	if h.freeSet.Rank(ctx, itemID) == 0 {
		return true
	}
	if snap == nil {
		return false
	}
	problemID, linked := snap.problemIDByItem[itemID]
	if !linked {
		return false
	}
	for _, sibling := range snap.itemsByProblem[problemID] {
		if h.freeSet.Rank(ctx, sibling) == 0 {
			return true
		}
	}
	return false
}

// ruleFreeItem applies the category rules to one placement.
//
// Guests are excluded unless the operator opted in: a rule states what a free
// ACCOUNT gets, and the guest taste window over the curated list stays the
// sign-in incentive.
func (h *Handler) ruleFreeItem(
	ctx context.Context, guest bool, itemID string, snap *catalogSnapshot,
) bool {
	if snap == nil {
		return false
	}
	if guest && !h.freeSet.RulesExtendToGuests(ctx) {
		return false
	}
	return h.freeSet.RuleFree(ctx, snap.courseByItem[itemID], snap.difficultyByItem[itemID])
}

// guestTasterSignInHint is the read-tier sign-in prompt served to signed-out
// guests on Medium/Hard problems outside the curated guest taster. Signed-in
// Free accounts open the whole problem without a paid plan.
func guestTasterSignInHint() entitlementkit.UnlockHint {
	return entitlementkit.UnlockHint{
		Locked:              true,
		MinPlan:             "free",
		RequiredEntitlement: entitlementkit.FlagPremiumContent,
		RequiresAuth:        true,
		Preview:             true,
		Access:              entitlementkit.AccessRead,
	}
}

// guestFreeSetGatedItem reports whether an anonymous guest is held to a
// read-tier preview on itemID by the active guest-taster policy under
// freeLearningPolicy. Signed-in accounts always bypass it.
func (h *Handler) guestFreeSetGatedItem(
	ctx context.Context, opts entitlementkit.ResolveOptions, itemID string,
) bool {
	if opts.ProfileID != "" || !h.freeLearningPolicy(ctx) || !h.freeSetActive(ctx) {
		return false
	}
	snap, loaded := h.loadCatalogSnapshot(ctx)
	if !loaded {
		snap = nil
	}
	return !h.freeSetPracticeable(ctx, opts, itemID, snap)
}

// guestFreeSetGatedPlacements reports whether every placement of a problem sits
// outside the active guest taster for an anonymous viewer under
// freeLearningPolicy. One guest-practiceable placement opens the problem.
func (h *Handler) guestFreeSetGatedPlacements(
	ctx context.Context, opts entitlementkit.ResolveOptions, placements []string,
) bool {
	if opts.ProfileID != "" || !h.freeLearningPolicy(ctx) || !h.freeSetActive(ctx) || len(placements) == 0 {
		return false
	}
	snap, loaded := h.loadCatalogSnapshot(ctx)
	if !loaded {
		snap = nil
	}
	for _, id := range placements {
		if h.freeSetPracticeable(ctx, opts, id, snap) {
			return false
		}
	}
	return true
}

// positionalGateApplies keeps a paywall active even when curated configuration
// is unavailable. Entitlement resolution still admits Pro and admins.
//
// It takes no caller or request state on purpose: the positional rule is
// unconditional, and the context/ResolveOptions it used to accept made it read
// like a per-viewer decision that had simply not been written yet.
func (h *Handler) positionalGateApplies() bool {
	return true
}

// loadCatalogSnapshot returns the memoized catalog snapshot. The boolean
// distinguishes a loaded snapshot from a load failure: false means the catalog
// could not be loaded (repo missing or query error) and positional callers
// must FAIL CLOSED rather than treat premium content as free.
//
// The cold path joins publicCatalogSnapshot — the same singleflight
// handleContentCatalog uses — so a paywall check cannot start a second catalog
// scan beside the one the studio page is already waiting on.
func (h *Handler) loadCatalogSnapshot(ctx context.Context) (*catalogSnapshot, bool) {
	snapshot, err := h.publicCatalogSnapshot(ctx)
	if err != nil || snapshot == nil {
		return nil, false
	}
	return snapshot, true
}

// positionalPremiumPaywall is the synthetic paywall applied to problem-kind
// content past the free per-topic allotment (and to positional evaluation
// when the rank map is unavailable). It flows through the same
// ContentAccessResolved path as real billing.paywalls rows, so admin bypass,
// premium_content flag holders, content grants, and offer purchases all keep
// unlocking, and UnlockHint carries min_plan.
func (h *Handler) positionalPremiumPaywall(itemID string) entitlement.Paywall {
	return entitlement.Paywall{
		RefType:             "item",
		RefID:               itemID,
		RequiredEntitlement: entitlementkit.FlagPremiumContent,
		Preview:             false,
	}
}

// positionalPaywallFor synthesizes the premium_content paywall for a
// problem-kind catalog item past the free per-topic allotment. Explicit
// billing.paywalls rows take precedence: callers must consult
// Registry.PaywallFor first and only fall back here when no row exists.
//
// A problem placed in several topics is positionally premium only when EVERY
// placement sits past the free allotment: the item's own rank is replaced by
// the MINIMUM rank across all placements of its linked problem, so a catalog
// card agrees with GET /api/content/problems/{id}, which frees the problem
// when any placement is free-rank. Items not linked to a problem keep their
// own rank.
//
// When the snapshot cannot be loaded the gate fails CLOSED: the item is
// treated as premium instead of free (the synthetic paywall still admits
// admins and premium_content holders via ContentAccessResolved). An item
// absent from a successfully loaded snapshot is a topic-less placement
// (topic_id-null case) and is never position-gated.
//
// With the curated free set active, curated MEMBERSHIP replaces the rank test
// entirely: position in a topic stops meaning anything and the authored list
// decides. When the policy is inactive, production and unclassified runtimes
// admit at most its explicit first entry; they never recover the legacy
// first-problem-per-topic allowance. Two consequences worth stating, because
// both differ from the positional rule:
//
//   - A topic-less item is gated rather than free. Membership is an allowlist,
//     so "not in the list" is a decision, not a gap in the data.
//   - A snapshot LOAD FAILURE no longer forces every item closed. Membership
//     lives in the free-set store, not the snapshot, so nothing is unknown; the
//     snapshot is needed only to fan out across sibling placements, and losing
//     that fan-out can only make FEWER items practiceable. Nothing leaks.
func (h *Handler) positionalPaywallFor(
	ctx context.Context, opts entitlementkit.ResolveOptions, itemID string,
) (entitlement.Paywall, bool) {
	snap, loaded := h.loadCatalogSnapshot(ctx)
	if h.freeSetActive(ctx) {
		if !loaded {
			snap = nil
		}
		if h.freeSetPracticeable(ctx, opts, itemID, snap) {
			return entitlement.Paywall{}, false
		}
		return h.positionalPremiumPaywall(itemID), true
	}
	if !config.IsDevelopment() || config.IsProduction() {
		if h.explicitStarterPracticeable(ctx, itemID, snap) {
			return entitlement.Paywall{}, false
		}
		return h.positionalPremiumPaywall(itemID), true
	}
	if !loaded {
		return h.positionalPremiumPaywall(itemID), true
	}
	rank, ok := snap.itemRanks[itemID]
	if !ok {
		return entitlement.Paywall{}, false
	}
	if pid, linked := snap.problemIDByItem[itemID]; linked {
		if min, ok := snap.minRankByProblem[pid]; ok {
			rank = min
		}
	}
	if rank < freeProblemsPerTopic {
		return entitlement.Paywall{}, false
	}
	return h.positionalPremiumPaywall(itemID), true
}
