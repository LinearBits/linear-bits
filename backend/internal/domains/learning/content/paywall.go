package content

import (
	"context"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// PaywallEngine is the narrow slice of the entitlement engine content reads.
// *entitlement.Engine satisfies it directly.
type PaywallEngine interface {
	HasPaywallRegistry() bool
	Resolve(ctx context.Context, opts entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error)
	ContentAccessResolved(ctx context.Context, opts entitlementkit.ResolveOptions, res *entitlementkit.Resolved, pw entitlementkit.Paywall, offerCache map[string]bool) (bool, entitlementkit.UnlockHint)
	FreeLearningPolicy(ctx context.Context) bool
	LoadPaywallCatalog(ctx context.Context) error
	InvalidatePaywallCatalog()
	PaywallFor(ctx context.Context, refType, refID string) (entitlementkit.Paywall, bool)
	HasPaywallRefType(ctx context.Context, refType string) bool
	TokenPriceCredits(ctx context.Context, action string) (cost int, ok bool, err error)
}

// SetEntitlementEngine wires catalog paywalls to resolved entitlements.
func (h *Handler) SetEntitlementEngine(e PaywallEngine) {
	h.engine = e
}

func (h *Handler) profileOrNil(r *http.Request) *identitykit.Profile {
	if h.auth == nil {
		return nil
	}
	p, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 || p == nil || p.IsAnonymous {
		return nil
	}
	return p
}

func resolveOpts(p *identitykit.Profile) entitlementkit.ResolveOptions {
	if p == nil || p.IsAnonymous {
		return entitlementkit.ResolveOptions{PlanID: "free", SubscriptionStatus: "none"}
	}
	return entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}
}

// applyCoursePaywalls mutates courses in place. Callers must pass a private
// deep clone (e.g. from loadPublicCatalog / cloneCatalog) so the shared
// catalog cache is never mutated.
func (h *Handler) applyCoursePaywalls(ctx context.Context, p *identitykit.Profile, courses []ContentCourse) []ContentCourse {
	if len(courses) == 0 {
		return courses
	}
	opts := resolveOpts(p)
	if h.engine == nil {
		lockCatalogWithoutEngine(courses)
		return courses
	}
	res := h.resolveAccount(ctx, opts)
	offerCache := map[string]bool{}
	for ci := range courses {
		c := &courses[ci]
		if opts.ProfileID == "" && !h.freeLearningPolicy(ctx) {
			if pw, ok := h.engine.PaywallFor(ctx, "course", c.ID); ok {
				allowed, hint := h.engine.ContentAccessResolved(ctx, opts, res, pw, offerCache)
				if !allowed {
					c.Locked = true
					c.Unlock = lockHint(hint, false)
				}
			}
		}
		for ti := range c.Topics {
			t := &c.Topics[ti]
			if opts.ProfileID == "" && !h.freeLearningPolicy(ctx) {
				if pw, ok := h.engine.PaywallFor(ctx, "topic", t.ID); ok {
					allowed, hint := h.engine.ContentAccessResolved(ctx, opts, res, pw, offerCache)
					if !allowed {
						t.Locked = true
						t.Unlock = lockHint(hint, false)
					}
				}
			}
			for ii := range t.Items {
				h.gateItemResolved(ctx, opts, res, offerCache, &t.Items[ii])
			}
		}
	}
	return courses
}

func lockItemWithoutEngine(item *ContentItem) {
	if item == nil {
		return
	}
	item.Locked = true
	item.Unlock = lockHint(entitlementkit.UnlockHint{}, false)
	stripItemGatedFields(item)
}

func lockCatalogWithoutEngine(courses []ContentCourse) {
	for ci := range courses {
		c := &courses[ci]
		c.Locked = true
		for ti := range c.Topics {
			t := &c.Topics[ti]
			t.Locked = true
			for ii := range t.Items {
				lockItemWithoutEngine(&t.Items[ii])
			}
		}
	}
}

func (h *Handler) gateItem(ctx context.Context, p *identitykit.Profile, item *ContentItem) {
	if item == nil {
		return
	}
	opts := resolveOpts(p)
	if h.engine == nil {
		lockItemWithoutEngine(item)
		return
	}
	// The single-item read says which library the problem is in, like the
	// catalog does (stamped before gating strips a locked item's problem id).
	if item.Kind == problemItemKind {
		item.AccessTier = accessTierFree
		if h.itemIsPro(ctx, item) {
			item.AccessTier = accessTierPro
		}
	}
	res := h.resolveAccount(ctx, opts)
	h.gateItemResolved(ctx, opts, res, map[string]bool{}, item)
}

func (h *Handler) gateItemResolved(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	res *entitlementkit.Resolved,
	offerCache map[string]bool,
	item *ContentItem,
) {
	if item == nil {
		return
	}
	if h.engine == nil {
		lockItemWithoutEngine(item)
		return
	}
	if opts.ProfileID != "" && item.Kind == problemItemKind &&
		h.accountHoldsItem(ctx, opts, res, offerCache, item) {
		return
	}
	pw, ok := h.engine.PaywallFor(ctx, "item", item.ID)
	itemRow := ok
	if !ok && item.Kind == problemItemKind && item.ProblemID != nil && *item.ProblemID != "" {
		pw, ok = h.engine.PaywallFor(ctx, "problem", *item.ProblemID)
	}
	positional := false
	// boughtThrough: a held offer for the problem carried the viewer through
	// its Pro-course wall, which the legacy course row below must not undo.
	boughtThrough := false
	if !ok && item.Kind == problemItemKind {
		// A Pro course is decided per problem across every placement, so the
		// card, the problem page and the batch probes agree (proCourseWall).
		// A held offer for the problem (a legacy item offer on any placement)
		// opens it, exactly as on the page (problemPlanWalls).
		problemID := h.itemProblemID(ctx, item)
		if cpw, walled, known := h.proCourseWall(ctx, problemID); walled || !known {
			if h.heldProblemOffer(ctx, opts, res, offerCache, problemID) {
				boughtThrough = true
			} else {
				pw, ok = cpw, true
			}
		}
	}
	// Legacy topic and course rows and the positional gate predate the free
	// learning policy and stay off while it is active (lessons included).
	if !ok && !boughtThrough && !h.freeLearningPolicy(ctx) {
		if item.TopicID != "" {
			pw, ok = h.engine.PaywallFor(ctx, "topic", item.TopicID)
		}
		if !ok && item.CourseID != "" {
			pw, ok = h.engine.PaywallFor(ctx, "course", item.CourseID)
		}
		if !ok && item.Kind == problemItemKind && h.positionalGateApplies() {
			// No explicit row: problem-kind items past the free per-topic
			// allotment fall under the synthetic positional gate.
			pw, ok = h.positionalPaywallFor(ctx, opts, item.ID)
			positional = ok
		}
	}
	if !ok {
		if item.Kind == problemItemKind && h.guestFreeSetGatedItem(ctx, opts, item.ID) {
			item.Locked = true
			item.Unlock = guestTasterSignInHint()
			stripItemForRead(item)
		}
		return
	}
	allowed, hint := h.engine.ContentAccessResolved(ctx, opts, res, pw, offerCache)
	if allowed && itemRow && item.Kind == problemItemKind {
		// A placement's own row is not the whole decision: the page judges
		// the problem's plan walls on top of it (finishProblemAccess). A held
		// item offer carries the buyer through the Pro-course wall there, so
		// only the problem's own row can still deny here.
		for _, wall := range h.problemPlanWalls(ctx, opts, res, offerCache, h.itemProblemID(ctx, item)) {
			if ok, wallHint := h.engine.ContentAccessResolved(ctx, opts, res, wall, offerCache); !ok {
				allowed, hint = false, wallHint
				break
			}
		}
	}
	if !allowed {
		if h.problemGrantCoversItem(ctx, res, item) {
			return
		}
		if item.Kind == problemItemKind {
			if positional {
				hint = problemSignInHint(opts, hint)
			} else {
				hint.RequiresAuth = opts.ProfileID == ""
			}
		}
		readTier := hint.Preview || positional
		hint = lockHint(hint, readTier)
		item.Locked = true
		item.Unlock = hint
		switch {
		case hint.Preview:
			stripItemForRead(item)
		case hint.Readable():
			stripItemForRead(item)
		default:
			stripItemGatedFields(item)
		}
	}
}

// problemGrantCoversItem reports whether a problem-scoped content grant — a
// token unlock, an individual purchase, or an admin grant — covers the problem
// this catalog item places.
//
// The bridge is needed because the two sides are keyed differently: grants name
// the PROBLEM, since that is what a reader buys and it should not matter which
// topic they reached it through, while the positional/free-set gate synthesizes
// an ITEM paywall. ContentAccessResolved compares a grant against the paywall's
// own ref, so without mapping the placement back to its problem an unlocked
// problem would still read "locked" on every card.
//
// Only consulted on the denial path, so the snapshot lookup costs nothing for
// the free items that make up most of a catalog response.
func (h *Handler) problemGrantCoversItem(
	ctx context.Context, res *entitlementkit.Resolved, item *ContentItem,
) bool {
	if res == nil || item == nil {
		return false
	}
	if item.ProblemID != nil && strings.TrimSpace(*item.ProblemID) != "" {
		return res.HasContent(entitlementkit.TokenTargetProblem, *item.ProblemID)
	}
	// Batch probes (ItemsLockedForProfile) carry only an id and kind, so the
	// linked problem has to come from the catalog snapshot.
	snap, loaded := h.loadCatalogSnapshot(ctx)
	if !loaded || snap == nil {
		return false
	}
	problemID, linked := snap.problemIDByItem[item.ID]
	if !linked {
		return false
	}
	return res.HasContent(entitlementkit.TokenTargetProblem, problemID)
}

func stripItemGatedFields(item *ContentItem) {
	item.ProblemID = nil
	item.LearningObjectives = nil
	item.Svg = ""
	item.Gist = ""
	item.PluginID = ""
	item.LessonBody = nil
}

// stripItemForRead is the READ-tier item redaction.
//
// ProblemID survives on purpose: it is the only handle the client has for
// opening the problem, and at this tier the problem IS readable. Card chrome
// (svg, icon, gist, plugin id) survives with it — an unopenable card with no
// picture is not a pitch.
//
// LessonBody and LearningObjectives do not: they are authored curriculum, not
// the problem statement, and the read tier's body comes from the problem
// endpoint where stripProblemForRead governs it.
//
// A blanking list rather than the whitelist stripProblemForRead uses, and
// deliberately: every other field on ContentItem is catalog chrome that a
// locked card still needs, so a field added here is far likelier to be metadata
// than goods. Failing closed would silently empty part of the card, which for a
// catalog listing is the worse error. The two authored fields are named; the
// paid body is not on this type.
func stripItemForRead(item *ContentItem) {
	item.LearningObjectives = nil
	item.LessonBody = nil
}

// lockHint stamps a denial with the fidelity the viewer keeps.
//
// readable marks the READ tier: the statement, narrative, pattern name and
// illustration are still served, while solutions, complexity, quiz, code
// pieces and hidden tests are withheld and every drill stays blocked. It is
// reserved for the synthetic positional/free-set gate — an authored
// billing.paywalls row is a purchase boundary and stays a full wall.
func lockHint(hint entitlementkit.UnlockHint, readable bool) entitlementkit.UnlockHint {
	if readable {
		hint.Access = entitlementkit.AccessRead
	} else {
		hint.Access = ""
	}
	return hint
}

// Synthetic guest denials on otherwise free problems point to sign-in.
func problemSignInHint(opts entitlementkit.ResolveOptions, hint entitlementkit.UnlockHint) entitlementkit.UnlockHint {
	hint.MinPlan = "free"
	hint.RequiresAuth = opts.ProfileID == ""
	return hint
}
