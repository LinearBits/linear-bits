package content

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// A problem sold on its own (an offer row on the problem) inside a Pro course:
// the card reads the problem row before the course wall, so a Free member who
// bought the offer gets an open card. The page and the write paths must open
// it too, while a member who did not buy it stays locked everywhere.
//
// The purchase is seeded through the offer cache: HasOfferAccess reads
// billing.purchases, which the in-memory engine has no table for.
func TestProCourseOfferRowOpensForItsBuyer(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	courses := []ContentCourse{
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "in-pro", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
		}}}},
	}
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	h := NewHandler(&stubStore{
		courses:       courses,
		problem:       &ContentProblem{ID: "two-sum", Narrative: "story"},
		itemIDsByProb: map[string][]string{"two-sum": {"in-pro"}},
	}, stubAuth{profile: free})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(
		[]entitlement.Paywall{
			{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
			{RefType: "problem", RefID: "two-sum", RequiredOfferID: "two-sum-pack"},
		},
		[]entitlement.GrantRule{{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		},
	))
	ctx := t.Context()
	opts := resolveOpts(free)
	res := h.resolveAccount(ctx, opts)

	for _, tc := range []struct {
		name   string
		bought bool
	}{
		{name: "buyer", bought: true},
		{name: "member without the offer", bought: false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cache := func() map[string]bool { return map[string]bool{"two-sum-pack": tc.bought} }

			card := ContentItem{ID: "in-pro", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum")}
			h.gateItemResolved(ctx, opts, res, cache(), &card)
			if card.Locked == tc.bought {
				t.Fatalf("card locked=%v, want %v (unlock=%+v)", card.Locked, !tc.bought, card.Unlock)
			}

			page := h.finishProblemAccess(ctx, problemAccess{
				opts: opts, res: res, offerCache: cache(), includeSecrets: true,
			}, "two-sum", "", []string{"in-pro"}, true)
			if page.locked == tc.bought {
				t.Fatalf("page locked=%v, want %v (unlock=%+v)", page.locked, !tc.bought, page.unlock)
			}
			if page.includeSecrets != tc.bought {
				t.Fatalf("page includeSecrets=%v, want %v", page.includeSecrets, tc.bought)
			}

			// The free-learning write path (ProblemsLockedForProfile) judges
			// these same walls.
			walls := h.problemPlanWalls(ctx, opts, res, cache(), "two-sum")
			if tc.bought && len(walls) != 0 {
				t.Fatalf("a held offer row left walls on the write path: %+v", walls)
			}
			if !tc.bought && len(walls) != 2 {
				t.Fatalf("an unheld offer row must keep both walls, got %+v", walls)
			}
		})
	}

	// Without a purchase row the real batch probe and page stay locked.
	if locked := h.ProblemsLockedForProfile(ctx, free, []string{"two-sum"}); !locked["two-sum"] {
		t.Fatal("batch probe opened an offer problem nobody bought")
	}
	if got := fetchProblem(t, h, "/api/content/problems/two-sum"); !got.Locked {
		t.Fatal("page opened an offer problem nobody bought")
	}
}

// A legacy item offer row sells the problem too: a member who bought it goes
// through the Pro-course wall on every placement's card, the page and the
// write paths, exactly like a problem-offer buyer. A member who did not buy
// it stays locked, and the item row still walls a guest.
func TestLegacyItemOfferRowOpensAProCourseProblemForItsBuyer(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	courses := []ContentCourse{
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "in-pro", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
			{ID: "in-pro-again", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
		}}}},
	}
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	h := NewHandler(&stubStore{
		courses:       courses,
		problem:       &ContentProblem{ID: "two-sum", Narrative: "story"},
		itemIDsByProb: map[string][]string{"two-sum": {"in-pro", "in-pro-again"}},
	}, stubAuth{profile: free})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(
		[]entitlement.Paywall{
			{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
			{RefType: "item", RefID: "in-pro", RequiredOfferID: "legacy-pack"},
		},
		[]entitlement.GrantRule{{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent:  {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.FlagPersonalization: {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		},
	))
	ctx := t.Context()
	placements := []string{"in-pro", "in-pro-again"}
	card := func(id string) ContentItem {
		return ContentItem{ID: id, CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum")}
	}

	for _, tc := range []struct {
		name     string
		viewer   *identitykit.Profile
		bought   bool
		wantOpen bool
	}{
		{name: "buyer", viewer: free, bought: true, wantOpen: true},
		{name: "member without the offer", viewer: free},
		{name: "guest", viewer: nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			opts := resolveOpts(tc.viewer)
			res := h.resolveAccount(ctx, opts)
			cache := func() map[string]bool { return map[string]bool{"legacy-pack": tc.bought} }

			for _, id := range placements {
				c := card(id)
				h.gateItemResolved(ctx, opts, res, cache(), &c)
				if c.Locked == tc.wantOpen {
					t.Fatalf("%s card locked=%v, want %v (unlock=%+v)", id, c.Locked, !tc.wantOpen, c.Unlock)
				}
			}
			page := h.finishProblemAccess(ctx, problemAccess{
				opts: opts, res: res, offerCache: cache(), includeSecrets: true,
			}, "two-sum", "", placements, true)
			if page.locked == tc.wantOpen {
				t.Fatalf("page locked=%v, want %v (unlock=%+v)", page.locked, !tc.wantOpen, page.unlock)
			}
			if page.includeSecrets != tc.wantOpen {
				t.Fatalf("page includeSecrets=%v, want %v", page.includeSecrets, tc.wantOpen)
			}
			// The free-learning write path judges these same walls.
			walls := h.problemPlanWalls(ctx, opts, res, cache(), "two-sum")
			if tc.wantOpen && len(walls) != 0 {
				t.Fatalf("a held item offer left walls on the write path: %+v", walls)
			}
			if !tc.wantOpen && len(walls) != 1 {
				t.Fatalf("without the offer the Pro-course wall must stay, got %+v", walls)
			}
		})
	}

	// Without a purchase row the real batch probe and page stay locked.
	if locked := h.ProblemsLockedForProfile(ctx, free, []string{"two-sum"}); !locked["two-sum"] {
		t.Fatal("batch probe opened a Pro-course problem nobody bought")
	}
	if got := fetchProblem(t, h, "/api/content/problems/two-sum"); !got.Locked {
		t.Fatal("page opened a Pro-course problem nobody bought")
	}
}

// A token unlock of a problem clears every wall on it once held, so the spend
// has to ask whether a plan is what opens the problem. A Pro-course problem is
// walled for a Free member and open to Pro; a problem in no Pro course is not
// walled at all.
func TestProblemPlanWalledForProfileNamesProCourseProblems(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	courses := []ContentCourse{
		{ID: "pro-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "in-pro", CourseID: "pro-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
		}}}},
		{ID: "free-course", Topics: []ContentTopic{{ID: "t2", Items: []ContentItem{
			{ID: "in-free", CourseID: "free-course", TopicID: "t2", Kind: problemItemKind, ProblemID: ptr("three-sum"), Title: "Three Sum"},
		}}}},
	}
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	pro := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000005", PlanID: "pro", SubscriptionStatus: "active"}
	h := NewHandler(&stubStore{
		courses:       courses,
		itemIDsByProb: map[string][]string{"two-sum": {"in-pro"}, "three-sum": {"in-free"}},
	}, stubAuth{profile: free})
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(
		[]entitlement.Paywall{
			{RefType: "course", RefID: "pro-course", RequiredEntitlement: entitlementkit.FlagPremiumContent, Preview: true},
		},
		[]entitlement.GrantRule{{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
		},
	))
	ctx := t.Context()
	if !h.ProblemPlanWalledForProfile(ctx, free, "two-sum") {
		t.Fatal("a Pro-course problem must need a plan for a Free member")
	}
	if h.ProblemPlanWalledForProfile(ctx, pro, "two-sum") {
		t.Fatal("Pro holds the Pro-course wall")
	}
	if h.ProblemPlanWalledForProfile(ctx, free, "three-sum") {
		t.Fatal("a problem in no Pro course is not plan-walled")
	}
}

func TestStandaloneProblemOfferRemainsLockedWithoutPurchaseAcrossPlansAndTokenGate(t *testing.T) {
	invalidateCatalogCache()
	t.Cleanup(invalidateCatalogCache)
	courses := []ContentCourse{
		{ID: "free-course", Topics: []ContentTopic{{ID: "t1", Items: []ContentItem{
			{ID: "in-free", CourseID: "free-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum"), Title: "Two Sum"},
		}}}},
	}
	free := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000004", PlanID: "free", SubscriptionStatus: "none"}
	starter := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000006", PlanID: "starter", SubscriptionStatus: "active"}
	pro := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000005", PlanID: "pro", SubscriptionStatus: "active"}

	h := NewHandler(&stubStore{
		courses:       courses,
		problem:       &ContentProblem{ID: "two-sum", Narrative: "story"},
		itemIDsByProb: map[string][]string{"two-sum": {"in-free"}},
	}, stubAuth{profile: pro})
	unlimited := entitlementkit.Unlimited
	h.SetEntitlementEngine(entitlement.NewMemoryEngine(
		[]entitlement.Paywall{
			{RefType: "problem", RefID: "two-sum", RequiredOfferID: "two-sum-pack"},
		},
		[]entitlement.GrantRule{
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPremiumContent},
			{SourceKind: entitlement.RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.MeterLearnTokens, Amount: &unlimited},
		},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
			entitlementkit.MeterLearnTokens:   {Key: entitlementkit.MeterLearnTokens, Kind: "meter", Active: true},
		},
	))
	ctx := t.Context()

	for _, viewer := range []*identitykit.Profile{free, starter, pro} {
		opts := resolveOpts(viewer)
		res := h.resolveAccount(ctx, opts)
		card := ContentItem{ID: "in-free", CourseID: "free-course", TopicID: "t1", Kind: problemItemKind, ProblemID: ptr("two-sum")}
		h.gateItemResolved(ctx, opts, res, map[string]bool{}, &card)
		if !card.Locked {
			t.Fatalf("plan=%s opened standalone offer card without purchase", viewer.PlanID)
		}
		page := h.finishProblemAccess(ctx, problemAccess{
			opts: opts, res: res, offerCache: map[string]bool{}, includeSecrets: true,
		}, "two-sum", "", []string{"in-free"}, true)
		if !page.locked || page.includeSecrets {
			t.Fatalf("plan=%s opened standalone offer problem page without purchase (locked=%v secrets=%v)", viewer.PlanID, page.locked, page.includeSecrets)
		}
		if !h.ProblemPlanWalledForProfile(ctx, viewer, "two-sum") {
			t.Fatalf("plan=%s bypassed standalone offer wall in ProblemPlanWalledForProfile", viewer.PlanID)
		}
	}
}
