package entitlement

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func testRegistry(rules []GrantRule, ents map[string]EntitlementDef) *Registry {
	reg := &Registry{}
	reg.cache = &catalogSnapshot{
		LoadedAt:     time.Now().UTC(),
		GrantRules:   rules,
		Entitlements: ents,
		Plans: map[string]Plan{
			planFree: {}, planStarter: {}, planPro: {},
		},
		PlanOrder: []string{planFree, planStarter, planPro},
	}
	return reg
}

func TestEffectivePlanID(t *testing.T) {
	if got := EffectivePlanID(planPro, "active"); got != planPro {
		t.Fatalf("active pro => %s", got)
	}
	if got := EffectivePlanID(planPro, "canceled"); got != planFree {
		t.Fatalf("canceled pro => %s", got)
	}
	if got := EffectivePlanID(planPro, "comp"); got != planPro {
		t.Fatalf("comp pro => %s", got)
	}
}

func TestEffectivePlanIDAtCompExpiry(t *testing.T) {
	now := time.Date(2026, 8, 8, 12, 0, 0, 0, time.UTC)
	future := now.Add(30 * 24 * time.Hour)
	past := now.Add(-time.Hour)

	if got := EffectivePlanIDAt(planPro, "comp", &future, now); got != planPro {
		t.Fatalf("active comp => %s", got)
	}
	if got := EffectivePlanIDAt(planPro, "comp", &past, now); got != planFree {
		t.Fatalf("expired comp => %s", got)
	}
	if got := EffectivePlanIDAt(planPro, "comp", &now, now); got != planFree {
		t.Fatalf("comp at period end => %s", got)
	}
	if got := EffectivePlanIDAt(planPro, "comp", nil, now); got != planPro {
		t.Fatalf("indefinite comp => %s", got)
	}
	// A healthy Stripe subscription ignores period end.
	if got := EffectivePlanIDAt(planPro, "active", &past, now); got != planPro {
		t.Fatalf("active stripe with past period end => %s", got)
	}
}

// Dunning is not cancellation: Stripe retries a failed renewal for days and the
// billing portal stays open for past_due. Dropping to free on the first failed
// charge took Pro away mid-cycle from someone Stripe still considered a
// subscriber.
func TestEffectivePlanIDAtDunningGrace(t *testing.T) {
	now := time.Date(2026, 8, 8, 12, 0, 0, 0, time.UTC)
	future := now.Add(10 * 24 * time.Hour)
	past := now.Add(-time.Hour)

	for _, tc := range []struct {
		name      string
		status    string
		periodEnd *time.Time
		want      string
	}{
		{"past_due inside the period keeps pro", "past_due", &future, planPro},
		{"unpaid inside the period keeps pro", "unpaid", &future, planPro},
		{"past_due after the period drops to free", "past_due", &past, planFree},
		{"unpaid after the period drops to free", "unpaid", &past, planFree},
		{"past_due at the exact period end drops to free", "past_due", &now, planFree},
		{"past_due with no period end drops to free", "past_due", nil, planFree},
		{"canceled is unaffected by any period end", "canceled", &future, planFree},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := EffectivePlanIDAt(planPro, tc.status, tc.periodEnd, now); got != tc.want {
				t.Fatalf("EffectivePlanIDAt(pro, %q) = %s, want %s", tc.status, got, tc.want)
			}
		})
	}
}

func TestResolveKeepsDunningSubscriberOnPaidLimits(t *testing.T) {
	a200, a5 := 200, 5
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a200},
		{SourceKind: RuleSourcePlan, SourceID: planFree, EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a5},
	}, map[string]EntitlementDef{
		entitlementkit.MeterJobApplies: {Key: entitlementkit.MeterJobApplies, Kind: "meter"},
	})
	eng := &Engine{Registry: reg}
	future := time.Now().UTC().Add(10 * 24 * time.Hour)
	res, err := eng.Resolve(context.Background(), entitlementkit.ResolveOptions{
		PlanID: planPro, SubscriptionStatus: "past_due", CurrentPeriodEnd: &future,
	})
	if err != nil {
		t.Fatal(err)
	}
	if res.EffectivePlan != planPro {
		t.Fatalf("effective=%s want pro during dunning", res.EffectivePlan)
	}
	if res.Limits[entitlementkit.MeterJobApplies] != 200 {
		t.Fatalf("dunning credits => %d want 200", res.Limits[entitlementkit.MeterJobApplies])
	}
}

func TestResolveExpiredCompFallsBackToFree(t *testing.T) {
	a200, a5 := 200, 5
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a200},
		{SourceKind: RuleSourcePlan, SourceID: planFree, EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a5},
	}, map[string]EntitlementDef{
		entitlementkit.MeterJobApplies: {Key: entitlementkit.MeterJobApplies, Kind: "meter"},
	})
	eng := &Engine{Registry: reg}
	past := time.Now().UTC().Add(-time.Hour)
	res, err := eng.Resolve(context.Background(), entitlementkit.ResolveOptions{
		PlanID: planPro, SubscriptionStatus: "comp", CurrentPeriodEnd: &past,
	})
	if err != nil {
		t.Fatal(err)
	}
	if res.EffectivePlan != planFree {
		t.Fatalf("effective=%s want free", res.EffectivePlan)
	}
	if res.Limits[entitlementkit.MeterJobApplies] != 5 {
		t.Fatalf("expired comp credits => %d want 5", res.Limits[entitlementkit.MeterJobApplies])
	}
}

func BenchmarkBulkAddonRules(b *testing.B) {
	amount := 7
	rules := make([]GrantRule, 240)
	for i := range rules {
		rules[i] = GrantRule{SourceKind: RuleSourceOffer, SourceID: "other", EntitlementKey: entitlementkit.MeterJobApplies, Amount: &amount}
	}
	rules[len(rules)-1].SourceID = "seats"
	reg := testRegistry(rules, map[string]EntitlementDef{entitlementkit.MeterJobApplies: {Key: entitlementkit.MeterJobApplies, Kind: "meter"}})
	for b.Loop() {
		out := &entitlementkit.Resolved{}
		snap, _ := reg.Snapshot(context.Background())
		applySnapshotRules(snap, out, RuleSourceOffer, "seats", 5000)
		if out.Limits[entitlementkit.MeterJobApplies] != 35000 {
			b.Fatal(out.Limits)
		}
	}
}

func TestResolvePlanAndAddonSumming(t *testing.T) {
	a200, a100 := 200, 100
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a200},
		{SourceKind: RuleSourceOffer, SourceID: "extra_applies_100", EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a100},
	}, map[string]EntitlementDef{
		entitlementkit.MeterJobApplies: {Key: entitlementkit.MeterJobApplies, Kind: "meter"},
	})
	// Simulate addon via manual resolve path: apply both plan and offer rules.
	res := PlanOnlyResolve(t.Context(), reg, planPro, "active")
	applyRules(context.Background(), reg, res, RuleSourceOffer, "extra_applies_100")
	if got := res.Limits[entitlementkit.MeterJobApplies]; got != 300 {
		t.Fatalf("plan+addon => %d want 300", got)
	}
}

func TestResolveUnlimited(t *testing.T) {
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterSemanticMatches, Amount: nil},
	}, map[string]EntitlementDef{
		entitlementkit.MeterSemanticMatches: {Key: entitlementkit.MeterSemanticMatches, Kind: "meter"},
	})
	res := PlanOnlyResolve(t.Context(), reg, planPro, "active")
	if res.Limits[entitlementkit.MeterSemanticMatches] != entitlementkit.Unlimited {
		t.Fatalf("want unlimited, got %d", res.Limits[entitlementkit.MeterSemanticMatches])
	}
}

func TestCanceledProFallback(t *testing.T) {
	a200, a5 := 200, 5
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a200},
		{SourceKind: RuleSourcePlan, SourceID: planFree, EntitlementKey: entitlementkit.MeterJobApplies, Amount: &a5},
	}, map[string]EntitlementDef{
		entitlementkit.MeterJobApplies: {Key: entitlementkit.MeterJobApplies, Kind: "meter"},
	})
	eng := &Engine{Registry: reg}
	res, err := eng.Resolve(context.Background(), entitlementkit.ResolveOptions{PlanID: planPro, SubscriptionStatus: "canceled"})
	if err != nil {
		t.Fatal(err)
	}
	if res.Limits[entitlementkit.MeterJobApplies] != 5 {
		t.Fatalf("canceled pro credits => %d want 5", res.Limits[entitlementkit.MeterJobApplies])
	}
}

func TestAdminBypass(t *testing.T) {
	reg := testRegistry(nil, nil)
	eng := &Engine{Registry: reg}
	res, err := eng.Resolve(context.Background(), entitlementkit.ResolveOptions{IsAdmin: true})
	if err != nil {
		t.Fatal(err)
	}
	if !res.HasFlag(entitlementkit.FlagAIResume) {
		t.Fatal("admin should have ai_resume")
	}
	if res.Limits[entitlementkit.MeterJobApplies] != entitlementkit.Unlimited {
		t.Fatalf("admin applies => %d", res.Limits[entitlementkit.MeterJobApplies])
	}
}

// Admins are Pro by default. Migration 335 left `is_admin` set on the owner
// alone, so a free-plan admin resolved as Free while the console called them staff.
func TestResolveProfileMakesAdminsPro(t *testing.T) {
	eng := &Engine{Registry: testRegistry(nil, nil)}
	for _, p := range []identitykit.Profile{
		{ID: "owner", AdminRole: identitykit.RoleOwner, IsAdmin: true, PlanID: planFree},
		{ID: "admin", AdminRole: identitykit.RoleAdmin, PlanID: planFree},
	} {
		res, err := eng.ResolveProfile(context.Background(), &p)
		if err != nil {
			t.Fatal(err)
		}
		if res.EffectivePlan != planPro || !res.HasFlag(entitlementkit.FlagPremiumContent) {
			t.Fatalf("%s resolved %q premium=%v, want pro", p.ID, res.EffectivePlan, res.HasFlag(entitlementkit.FlagPremiumContent))
		}
	}
}

func TestHasContentEmptyIsDeny(t *testing.T) {
	res := &entitlementkit.Resolved{Content: map[string]bool{}}
	if res.HasContent("item", "abc") {
		t.Fatal("empty content map must deny specific refs")
	}
	res.Content["item:abc"] = true
	if !res.HasContent("item", "abc") {
		t.Fatal("explicit grant should allow")
	}
	if res.HasContent("item", "other") {
		t.Fatal("ungranted ref must deny")
	}
}

func TestProPremiumContentFlags(t *testing.T) {
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.FlagPremiumContent},
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.FlagProblemScenes},
	}, map[string]EntitlementDef{
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag"},
		entitlementkit.FlagProblemScenes:  {Key: entitlementkit.FlagProblemScenes, Kind: "flag"},
	})
	cases := []struct {
		name   string
		planID string
		status string
		want   bool
	}{
		{"active pro has both flags", planPro, "active", true},
		{"comped pro has both flags", planPro, "comp", true},
		{"canceled pro resolves as free", planPro, "canceled", false},
		{"free never gets them", planFree, "active", false},
		{"starter never gets them", planStarter, "active", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			res := PlanOnlyResolve(t.Context(), reg, tc.planID, tc.status)
			if res.HasFlag(entitlementkit.FlagPremiumContent) != tc.want {
				t.Fatalf("premium_content=%v want %v", res.HasFlag(entitlementkit.FlagPremiumContent), tc.want)
			}
			if res.HasFlag(entitlementkit.FlagProblemScenes) != tc.want {
				t.Fatalf("problem_scenes=%v want %v", res.HasFlag(entitlementkit.FlagProblemScenes), tc.want)
			}
		})
	}
	eng := &Engine{Registry: reg}
	if got := MinPlanFor(t.Context(), eng, entitlementkit.FlagPremiumContent); got != planPro {
		t.Fatalf("min plan for premium_content=%q want pro", got)
	}
}

func TestMinPlanFor(t *testing.T) {
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planStarter, EntitlementKey: entitlementkit.FlagPlans},
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.FlagAIResume},
	}, map[string]EntitlementDef{
		entitlementkit.FlagPlans:    {Key: entitlementkit.FlagPlans, Kind: "flag"},
		entitlementkit.FlagAIResume: {Key: entitlementkit.FlagAIResume, Kind: "flag"},
	})
	eng := &Engine{Registry: reg}
	if got := MinPlanFor(t.Context(), eng, entitlementkit.FlagPlans); got != planStarter {
		t.Fatalf("plans => %s", got)
	}
	if got := MinPlanFor(t.Context(), eng, entitlementkit.FlagAIResume); got != planPro {
		t.Fatalf("ai_resume => %s", got)
	}
	for _, flag := range []string{
		entitlementkit.FlagMemorization, entitlementkit.FlagScheduling,
		entitlementkit.FlagPremiumContent, entitlementkit.FlagProblemScenes,
	} {
		if got := MinPlanFor(t.Context(), nil, flag); got != planFree {
			t.Fatalf("fallback %s => %s, want free", flag, got)
		}
	}
	for _, flag := range []string{
		entitlementkit.FlagDebugTrace, entitlementkit.FlagExtraSolutions,
		entitlementkit.FlagGames, entitlementkit.FlagPlans,
		entitlementkit.FlagPrintablePacks, entitlementkit.FlagTimedAssessments,
		entitlementkit.FlagVideoCreatives, entitlementkit.FlagPersonalization,
		entitlementkit.FlagCompanyLoops, entitlementkit.FlagDepthRooms,
	} {
		// Pass nil for `plans` because the partial registry above explicitly grants it to starter.
		e := eng
		if flag == entitlementkit.FlagPlans {
			e = nil
		}
		if got := MinPlanFor(t.Context(), e, flag); got != planPro {
			t.Fatalf("fallback with partial registry %s => %s, want pro", flag, got)
		}
	}
}

func TestCatalogEmitsPlansInPlanOrder(t *testing.T) {
	reg := testRegistry(nil, nil)
	// Deliberately scramble PlanOrder relative to map insertion noise.
	reg.cache.PlanOrder = []string{planFree, planStarter, planPro}

	cat, err := reg.Catalog(context.Background())
	if err != nil {
		t.Fatalf("Catalog: %v", err)
	}
	if len(cat.Plans) != 3 {
		t.Fatalf("len(plans)=%d want 3", len(cat.Plans))
	}
	want := []string{planFree, planStarter, planPro}
	for i, id := range want {
		if cat.Plans[i].ID != id {
			t.Fatalf("plans[%d]=%q want %q (full=%v)", i, cat.Plans[i].ID, id, cat.Plans)
		}
	}
}

func TestPlanOnlyResolveAtExpiredComp(t *testing.T) {
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.FlagMemorization},
	}, map[string]EntitlementDef{
		entitlementkit.FlagMemorization: {Key: entitlementkit.FlagMemorization, Kind: "flag"},
	})
	now := time.Date(2026, 8, 8, 12, 0, 0, 0, time.UTC)
	past := now.Add(-time.Hour)
	res := PlanOnlyResolveAt(t.Context(), reg, planPro, "comp", &past, now)
	if res.EffectivePlan != planFree {
		t.Fatalf("effective=%s want free", res.EffectivePlan)
	}
	if res.HasFlag(entitlementkit.FlagMemorization) {
		t.Fatal("expired comp must not keep memorization from plan rules")
	}
}

func TestApplyGrantIgnoresNilAmountMeterKeys(t *testing.T) {
	out := &entitlementkit.Resolved{Flags: map[string]bool{}, Limits: map[string]int{}}
	applyGrantWithSnapshot(nil, out, Grant{EntitlementKey: entitlementkit.MeterAIRequests, Amount: nil})
	if out.Flags[entitlementkit.MeterAIRequests] {
		t.Fatal("nil-amount ai_requests grant must not become a flag")
	}
	if _, ok := out.Limits[entitlementkit.MeterAIRequests]; ok {
		t.Fatal("nil-amount meter grant must not invent a limit")
	}
	applyGrantWithSnapshot(nil, out, Grant{EntitlementKey: entitlementkit.FlagMemorization, Amount: nil})
	if !out.Flags[entitlementkit.FlagMemorization] {
		t.Fatal("nil-amount flag grant must still set the flag")
	}
	amount := 20
	applyGrantWithSnapshot(nil, out, Grant{EntitlementKey: entitlementkit.MeterAIRequests, Amount: &amount})
	if out.Limits[entitlementkit.MeterAIRequests] != 20 {
		t.Fatalf("amounted meter grant => %d", out.Limits[entitlementkit.MeterAIRequests])
	}
}

func TestPlanOnlyResolveWithContentRuleAndCatalogAwareGrants(t *testing.T) {
	reg := testRegistry([]GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, ContentRefType: "course", ContentRefID: "sys-design"},
	}, map[string]EntitlementDef{
		entitlementkit.FlagMemorization: {Key: entitlementkit.FlagMemorization, Kind: "flag", Active: true},
		"custom_meter":                  {Key: "custom_meter", Kind: "meter", Active: true},
	})
	res := PlanOnlyResolve(t.Context(), reg, planPro, "active")
	if !res.HasContent("course", "sys-design") {
		t.Fatal("PlanOnlyResolve must populate Content map without panicking on content grant rules")
	}

	snap, _ := reg.Snapshot(context.Background())
	// A grant for an entitlement removed/deactivated from the active catalog snapshot must not apply.
	applyGrantWithSnapshot(snap, res, Grant{EntitlementKey: "deactivated_flag"})
	if res.HasFlag("deactivated_flag") {
		t.Fatal("grant for deactivated/absent catalog entitlement must not unlock flag")
	}
	// A nil-amount credit grant for a custom catalog meter must not become a boolean flag.
	applyGrantWithSnapshot(snap, res, Grant{EntitlementKey: "custom_meter", Amount: nil})
	if res.HasFlag("custom_meter") {
		t.Fatal("nil-amount custom meter grant must not become a boolean flag")
	}
	// A flag grant with a non-nil amount must still resolve as a flag, never a limit.
	one := 1
	applyGrantWithSnapshot(snap, res, Grant{EntitlementKey: entitlementkit.FlagMemorization, Amount: &one})
	if !res.HasFlag(entitlementkit.FlagMemorization) {
		t.Fatal("flag grant with amount must still set flag")
	}
	if _, ok := res.Limits[entitlementkit.FlagMemorization]; ok {
		t.Fatal("flag grant must not populate Limits")
	}
}

func TestHasCompletedPurchaseSQLRequiresCompletedStatus(t *testing.T) {
	// Source contract: empty status must not count as a completed purchase.
	body, err := os.ReadFile("resolve.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(body)
	if !strings.Contains(src, "and status = 'completed'") {
		t.Fatal("hasCompletedPurchase must require status = completed")
	}
	if strings.Contains(src, "status = '' or status = 'completed'") {
		t.Fatal("hasCompletedPurchase still treats empty status as completed")
	}
	// Offer access and Resolve must agree: an active add-on row with no period
	// end is not a live subscription and must not open offer-gated content.
	if strings.Contains(src, "current_period_end is null or current_period_end > now()") {
		t.Fatal("hasActiveAddonOrPurchase still grants an add-on with no period end")
	}
}

func TestResolveBulkSubscriptionItemPostgres(t *testing.T) {
	e, owner, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, owner)
	if _, err := e.db.Pool().Exec(ctx, `insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount) values ('offer', $1, $2, 7)`, c.addon, c.meterA); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = e.db.Pool().Exec(context.Background(), `delete from billing.grant_rules where source_kind='offer' and source_id=$1`, c.addon)
	})
	e.Registry.Invalidate()
	end := time.Now().UTC().Add(time.Hour)
	if err := e.UpsertSubscriptionItem(ctx, SubscriptionItem{
		ProfileID: owner, OfferID: c.addon, Quantity: 5000, CurrentPeriodEnd: &end,
		StripeSubscriptionID: "sub_bulk_" + owner, StripeSubscriptionItemID: "si_bulk_" + owner, Status: "active",
	}); err != nil {
		t.Fatal(err)
	}
	result, err := e.Resolve(ctx, entitlementkit.ResolveOptions{ProfileID: owner})
	if err != nil {
		t.Fatal(err)
	}
	if got := result.Limits[c.meterA]; got != 35000 {
		t.Fatalf("5000 add-ons at 7 credits resolved to %d", got)
	}
}

func TestRecurringAddonAccessRequiresFiniteLivePeriodPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	offerID := "period-test-addon-" + profileID
	if _, err := e.db.Pool().Exec(ctx, `
insert into billing.offers (id, kind, title, active)
values ($1, 'addon_recurring', 'Period test add-on', false)`, offerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = e.db.Pool().Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid and offer_id = $2`, profileID, offerID)
		_, _ = e.db.Pool().Exec(context.Background(), `delete from billing.offers where id = $1`, offerID)
	})
	future := time.Now().UTC().Add(24 * time.Hour)
	past := time.Now().UTC().Add(-time.Hour)
	for _, tc := range []struct {
		name   string
		end    *time.Time
		access bool
	}{
		{"missing period", nil, false},
		{"live period", &future, true},
		{"ended period", &past, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if err := e.UpsertSubscriptionItem(ctx, SubscriptionItem{
				ProfileID: profileID, OfferID: offerID, Quantity: 1,
				StripeSubscriptionItemID: "si_period_test", StripeSubscriptionID: "sub_period_test",
				Status: "active", CurrentPeriodEnd: tc.end,
			}); err != nil {
				t.Fatal(err)
			}
			addons, err := e.ListActiveAddons(ctx, profileID)
			if err != nil {
				t.Fatal(err)
			}
			access := e.HasOfferAccess(ctx, profileID, offerID)
			if got := len(addons) == 1; got != tc.access || access != tc.access {
				t.Fatalf("period=%v active add-ons=%d access=%v; want %v", tc.end, len(addons), access, tc.access)
			}
		})
	}
}

// Dunning is not cancellation for an add-on either: like the plan, it keeps
// access through the period Stripe is still collecting for, and ending its
// subscription ends that access too.
func TestRecurringAddonKeepsAccessThroughDunningPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	offerID := "dunning-test-addon-" + profileID
	if _, err := e.db.Pool().Exec(ctx, `
insert into billing.offers (id, kind, title, active)
values ($1, 'addon_recurring', 'Dunning test add-on', false)`, offerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = e.db.Pool().Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid and offer_id = $2`, profileID, offerID)
		_, _ = e.db.Pool().Exec(context.Background(), `delete from billing.offers where id = $1`, offerID)
	})
	future := time.Now().UTC().Add(24 * time.Hour)
	past := time.Now().UTC().Add(-time.Hour)
	upsert := func(status string, end *time.Time) {
		t.Helper()
		if err := e.UpsertSubscriptionItem(ctx, SubscriptionItem{
			ProfileID: profileID, OfferID: offerID, Quantity: 1,
			StripeSubscriptionItemID: "si_dunning_test", StripeSubscriptionID: "sub_dunning_test",
			Status: status, CurrentPeriodEnd: end,
		}); err != nil {
			t.Fatal(err)
		}
	}
	check := func(label string, want bool) {
		t.Helper()
		addons, err := e.ListActiveAddons(ctx, profileID)
		if err != nil {
			t.Fatal(err)
		}
		if access := e.HasOfferAccess(ctx, profileID, offerID); access != want || (len(addons) == 1) != want {
			t.Fatalf("%s: access=%v listed=%d, want %v", label, access, len(addons), want)
		}
	}
	for _, tc := range []struct {
		status string
		end    *time.Time
		want   bool
	}{
		{"past_due", &future, true},
		{"unpaid", &future, true},
		{"trialing", &future, true},
		{"past_due", &past, false},
		{"past_due", nil, false},
		{"incomplete", &future, false},
		{"canceled", &future, false},
	} {
		upsert(tc.status, tc.end)
		check(tc.status, tc.want)
	}
	upsert("past_due", &future)
	if err := e.CancelSubscriptionItemsForStripeSubExcept(ctx, profileID, "sub_dunning_test", nil); err != nil {
		t.Fatal(err)
	}
	check("past_due after its subscription ended", false)
}

func TestResolveCacheExpiresAtEarliestGrantAndAddonBoundary(t *testing.T) {
	eng := NewMemoryEngine(nil, nil, map[string]EntitlementDef{
		entitlementkit.FlagPremiumContent: {Key: entitlementkit.FlagPremiumContent, Kind: "flag", Active: true},
	})
	ctx := context.Background()
	opts := entitlementkit.ResolveOptions{ProfileID: "11111111-1111-4111-8111-111111111111", PlanID: "free", SubscriptionStatus: "none"}
	grantExpiry := time.Now().UTC().Add(35 * time.Millisecond)
	builds := 0
	resolveOnce := func() *entitlementkit.Resolved {
		t.Helper()
		res, err := eng.resolveCached(ctx, opts, func(context.Context) (*entitlementkit.Resolved, error) {
			builds++
			now := time.Now().UTC()
			out := &entitlementkit.Resolved{
				EffectivePlan: planFree,
				Flags:         map[string]bool{},
				Limits:        map[string]int{},
				Content:       map[string]bool{},
			}
			if grantExpiry.After(now) {
				noteResolvedExpiry(out, &grantExpiry)
				out.Flags[entitlementkit.FlagPremiumContent] = true
				out.Content[entitlementkit.ContentKey("problem", "two-sum")] = true
			}
			return out, nil
		})
		if err != nil {
			t.Fatal(err)
		}
		return res
	}

	first := resolveOnce()
	second := resolveOnce()
	if !first.HasFlag(entitlementkit.FlagPremiumContent) || !second.HasContent("problem", "two-sum") || builds != 1 {
		t.Fatalf("expected initial grant cached before expiry: builds=%d first=%+v second=%+v", builds, first, second)
	}
	time.Sleep(50 * time.Millisecond)
	after := resolveOnce()
	if after.HasFlag(entitlementkit.FlagPremiumContent) || after.HasContent("problem", "two-sum") || builds != 2 {
		t.Fatalf("resolve cache served expired grant past EarliestExpiry: builds=%d after=%+v", builds, after)
	}
}
