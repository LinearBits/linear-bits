package billing

import (
	"slices"
	"strings"
	"testing"
	"time"

	embeddeddb "github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func TestClearDefaultEngineIfKeepsNewerService(t *testing.T) {
	previous := engineOrNil()
	t.Cleanup(func() { SetDefaultEngine(previous) })
	first := &entitlement.Engine{}
	second := &entitlement.Engine{}

	SetDefaultEngine(first)
	ClearDefaultEngineIf(second)
	if got := engineOrNil(); got != first {
		t.Fatal("cleared another service's engine")
	}
	SetDefaultEngine(second)
	ClearDefaultEngineIf(first)
	if got := engineOrNil(); got != second {
		t.Fatal("closing an older service cleared the current engine")
	}
	ClearDefaultEngineIf(second)
	if got := engineOrNil(); got != nil {
		t.Fatal("closed service engine remains reachable")
	}
}

func TestEffectivePlanID(t *testing.T) {
	if got := EffectivePlanID(PlanPro, "active"); got != PlanPro {
		t.Fatalf("active pro => %s", got)
	}
	if got := EffectivePlanID(PlanPro, "canceled"); got != PlanFree {
		t.Fatalf("canceled pro => %s", got)
	}
	if got := EffectivePlanID(PlanStarter, "trialing"); got != PlanStarter {
		t.Fatalf("trialing starter => %s", got)
	}
	// Admin "grant comp access" must keep the nominal plan's entitlements.
	if got := EffectivePlanID(PlanPro, "comp"); got != PlanPro {
		t.Fatalf("comp pro => %s (grant-comp must not strip paid features)", got)
	}
	now := time.Date(2026, 8, 8, 12, 0, 0, 0, time.UTC)
	past := now.Add(-time.Hour)
	future := now.Add(24 * time.Hour)
	if got := EffectivePlanIDAt(PlanPro, "comp", &past, now); got != PlanFree {
		t.Fatalf("expired comp => %s", got)
	}
	if got := EffectivePlanIDAt(PlanPro, "comp", &future, now); got != PlanPro {
		t.Fatalf("timed comp still active => %s", got)
	}
	if got := EffectivePlanIDAt(PlanPro, "active", &past, now); got != PlanPro {
		t.Fatalf("stripe active ignores period end => %s", got)
	}
	if got := MonthlyApplyCredits(PlanPro, "comp"); got != 200 {
		t.Fatalf("comp pro credits => %d, want 200", got)
	}
	// MonthlyApplyCredits' tiering itself is independent of catalog features
	// (only reachable via a custom catalog on this Learn-only service).
	if got := MonthlyApplyCredits(PlanStarter, "active"); got != 5 {
		t.Fatalf("starter credits => %d, want 5", got)
	}
	if got := MonthlyApplyCredits(PlanFree, "none"); got != 5 {
		t.Fatalf("free credits => %d, want 5", got)
	}
	if got := MonthlyApplyCredits(PlanPro, "canceled"); got != 5 {
		t.Fatalf("canceled pro credits => %d, want 5 (falls back to free allotment)", got)
	}
}

// defaultCatalogHas reads the DB-outage fallback catalog for an effective plan.
func defaultCatalogHas(planID, status, feature string) bool {
	planID = EffectivePlanIDAt(planID, status, nil, time.Now().UTC())
	for _, plan := range Catalog() {
		if plan.ID == planID {
			return slices.Contains(plan.Features, feature)
		}
	}
	return false
}

func TestDefaultCatalogFeatures(t *testing.T) {
	if !defaultCatalogHas(PlanFree, "none", FeatureCanvas) {
		t.Fatal("free should have canvas")
	}
	// Migration 139: coding-interview plans are a free-plan feature now.
	if !defaultCatalogHas(PlanFree, "none", FeaturePlans) {
		t.Fatal("free should have plans")
	}
	if !defaultCatalogHas(PlanFree, "none", FeatureMemorization) {
		t.Fatal("free should have saved progress and spaced review")
	}
	if !defaultCatalogHas(PlanFree, "none", FeatureExtraSolutions) || !defaultCatalogHas(PlanStarter, "active", FeatureExtraSolutions) {
		t.Fatal("Free and Starter should have all reference solutions")
	}
	if !defaultCatalogHas(PlanPro, "active", FeatureMemorization) {
		t.Fatal("pro should have memorization")
	}
	if !defaultCatalogHas(PlanPro, "active", FeatureExtraSolutions) {
		t.Fatal("pro should have extra_solutions")
	}
	// Migration 240: a printout of a plan you already built is not a second
	// thing to sell.
	if !defaultCatalogHas(PlanFree, "none", FeaturePrintablePacks) {
		t.Fatal("free should have printable_packs")
	}
	if !defaultCatalogHas(PlanStarter, "active", FeaturePrintablePacks) {
		t.Fatal("starter should have printable_packs")
	}
	if !defaultCatalogHas(PlanFree, "none", FeatureTimedAssessments) {
		t.Fatal("free should have timed_assessments")
	}
	if !defaultCatalogHas(PlanPro, "active", FeaturePrintablePacks) {
		t.Fatal("pro should have printable_packs")
	}
	if !defaultCatalogHas(PlanPro, "active", FeatureTimedAssessments) {
		t.Fatal("pro should have timed_assessments")
	}
	if defaultCatalogHas(PlanPro, "active", "problem_videos") {
		t.Fatal("retired problem_videos must not remain granted to pro")
	}
	if defaultCatalogHas(PlanFree, "none", FeatureAutoApply) {
		t.Fatal("free should not have managed AI Apply")
	}
	if !defaultCatalogHas(PlanFree, "none", FeatureJobs) {
		t.Fatal("free should have job tracking")
	}
	if !defaultCatalogHas(PlanFree, "none", FeatureResumes) {
		t.Fatal("free should have resumes (Learn's own résumé tooling)")
	}
	if !defaultCatalogHas(PlanStarter, "active", FeaturePlans) {
		t.Fatal("starter should have plans")
	}
	if !defaultCatalogHas(PlanStarter, "active", FeatureJobs) || !defaultCatalogHas(PlanPro, "active", FeatureAutoApply) {
		t.Fatal("starter should have job tracking and Pro should have managed AI Apply")
	}
	if !defaultCatalogHas(PlanPro, "active", FeatureNewFeatures) {
		t.Fatal("pro should have new_features")
	}
	if defaultCatalogHas(PlanPro, "active", FeatureAIResume) {
		t.Fatal("customer-funded AI résumé tooling is not yet sold in the Pro plan")
	}
}

// Dunning is not cancellation: Stripe retries a failed renewal for days, and the
// billing portal stays open for past_due so the customer can fix their card.
// Revoking on the first failed charge took Pro away mid-cycle from someone who
// was still, as far as Stripe was concerned, a subscriber.
func TestDunningKeepsThePlanUntilTheCollectedPeriodEnds(t *testing.T) {
	now := time.Date(2026, 8, 8, 12, 0, 0, 0, time.UTC)
	past := now.Add(-time.Hour)
	future := now.Add(10 * 24 * time.Hour)

	for _, tc := range []struct {
		name      string
		status    string
		periodEnd *time.Time
		want      string
	}{
		{"past_due inside the period keeps pro", "past_due", &future, PlanPro},
		{"unpaid inside the period keeps pro", "unpaid", &future, PlanPro},
		{"past_due after the period drops to free", "past_due", &past, PlanFree},
		{"unpaid after the period drops to free", "unpaid", &past, PlanFree},
		{"past_due at the exact period end drops to free", "past_due", &now, PlanFree},
		// No deadline means no bounded grace, and an unbounded grace never
		// revokes at all — so fail closed.
		{"past_due with no period end drops to free", "past_due", nil, PlanFree},
		{"canceled is unaffected by any period end", "canceled", &future, PlanFree},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := EffectivePlanIDAt(PlanPro, tc.status, tc.periodEnd, now); got != tc.want {
				t.Fatalf("EffectivePlanIDAt(pro, %q) = %s, want %s", tc.status, got, tc.want)
			}
		})
	}

}

func TestExpiredCompCreditsAndFeatures(t *testing.T) {
	past := time.Now().UTC().Add(-time.Hour)
	future := time.Now().UTC().Add(24 * time.Hour)
	if got := MonthlyApplyCreditsAt(PlanPro, "comp", &past); got != 5 {
		t.Fatalf("expired comp credits => %d want 5", got)
	}
	if got := MonthlyApplyCreditsAt(PlanPro, "comp", &future); got != 200 {
		t.Fatalf("active timed comp credits => %d want 200", got)
	}
}

// TestDefaultCatalogMirrorsPersonalizationMigration pins the DB-outage catalog
// to the migration that owns the current plan descriptions.
//
// defaultCatalog is served only when the DB-backed plan_catalog is unreachable
// — which is precisely when nobody is watching and a visitor is still reading
// plan cards. Drift here fails nothing at runtime; it just quietly advertises
// the retired flag-based product to whoever loaded /pricing during the outage.
// So the strings are compared against the migration that owns them rather than
// restated here.
func TestDefaultCatalogMirrorsEasyOnlyFreeMigration(t *testing.T) {
	const baseline = "009_platform_defaults_and_cms.sql"
	baselineBody, err := embeddeddb.Migrations.ReadFile("migrations/" + baseline)
	if err != nil {
		t.Fatal(err)
	}
	const easyOnly = "20261214043754_easy_only_free_problems.sql"
	easyOnlyBody, err := embeddeddb.Migrations.ReadFile("migrations/" + easyOnly)
	if err != nil {
		t.Fatal(err)
	}

	for _, plan := range defaultCatalog() {
		want := freePlanDescription
		owner := easyOnly
		ownerBody := easyOnlyBody
		if plan.ID == PlanPro {
			want = proPlanDescription
		} else if plan.ID == PlanStarter {
			want = starterPlanDescription
			owner = baseline
			ownerBody = baselineBody
		}
		if plan.Description != want {
			t.Errorf("plan %q (%s) description = %q, want %q",
				plan.ID, plan.Interval, plan.Description, want)
		}
		// A description the migration never writes is by definition drift: the
		// DB catalog would serve one string and this fallback another.
		if !strings.Contains(string(ownerBody), plan.Description) {
			t.Errorf("plan %q description is not the copy %s seeds: %q",
				plan.ID, owner, plan.Description)
		}
		// The retired 239 copy promised every problem outright — the exact claim
		// the wallet replaced.
		if strings.Contains(plan.Description, "Every problem and core judged coding") {
			t.Errorf("plan %q still carries the retired pre-token Free claim", plan.ID)
		}
		if strings.Contains(plan.Description, "unlimited code runs") {
			t.Errorf("plan %q promises unlimited runs; every plan is metered since 305", plan.ID)
		}
		if plan.ID == PlanFree && strings.Contains(plan.Description, "saved learning") {
			t.Errorf("Free copy still promises account-saved learning, which is Pro again")
		}
	}
}

func TestFallbackPlansMatchEasyOnlyFreePolicy(t *testing.T) {
	easyOnlyBody, err := embeddeddb.Migrations.ReadFile("migrations/20261214043754_easy_only_free_problems.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(easyOnlyBody)

	byID := map[string][]string{}
	for _, plan := range defaultCatalog() {
		if _, seen := byID[plan.ID]; !seen {
			byID[plan.ID] = plan.Features
		}
	}
	for _, planID := range []string{PlanFree, PlanStarter} {
		for _, feature := range []string{
			FeatureMemorization, FeaturePrintablePacks,
			FeatureProblemScenes, FeatureTimedAssessments, FeatureDebugTrace,
			FeatureExtraSolutions,
		} {
			if !slices.Contains(byID[planID], feature) {
				t.Errorf("fallback plan %q is missing free feature %q",
					planID, feature)
			}
		}
		if slices.Contains(byID[planID], FeaturePremiumContent) {
			t.Errorf("fallback plan %q must not grant %q now that only Easy problems are free",
				planID, FeaturePremiumContent)
		}
	}
	if !slices.Contains(byID[PlanPro], FeaturePremiumContent) {
		t.Errorf("fallback pro plan must keep %s", FeaturePremiumContent)
	}
	if !strings.Contains(sql, "DELETE FROM billing.grant_rules") || !strings.Contains(sql, "entitlement_key = 'premium_content'") {
		t.Fatal("easy-only migration must revoke premium_content from free and starter grant_rules")
	}
	// Saving learning to the account is Pro (legacy Starter keeps its grant); Free must NOT carry personalization.
	baselineBody, err := embeddeddb.Migrations.ReadFile("migrations/009_platform_defaults_and_cms.sql")
	if err != nil {
		t.Fatal(err)
	}
	baselineSQL := string(baselineBody)
	if strings.Contains(baselineSQL, "'plan', 'free', 'personalization'") {
		t.Fatal("default grant rules must not grant Free the personalization entitlement")
	}
	if !strings.Contains(baselineSQL, "'plan', 'pro', 'personalization'") {
		t.Fatal("default grant rules must grant Pro the personalization entitlement")
	}
	if slices.Contains(byID[PlanFree], FeaturePersonalization) {
		t.Fatal("Free fallback saves learning to the account; that is Pro")
	}
	if !slices.Contains(byID[PlanStarter], FeaturePersonalization) {
		t.Fatal("legacy Starter fallback lost the saved-learning grant its subscribers hold")
	}
	if slices.Contains(byID[PlanFree], FeatureScheduling) || slices.Contains(byID[PlanStarter], FeatureScheduling) {
		t.Fatal("free and Starter fallback must preserve the existing scheduling entitlement")
	}
	if !slices.Contains(byID[PlanPro], FeaturePersonalization) {
		t.Fatal("Pro fallback is missing personalization")
	}
	if !slices.Contains(byID[PlanPro], FeatureScheduling) {
		t.Fatal("Pro fallback is missing saved scheduling")
	}
	if slices.Contains(byID[PlanFree], FeatureCodeExecution) {
		t.Fatal("Free fallback grants sandbox code runs")
	}
	if !slices.Contains(byID[PlanPro], FeatureCodeExecution) ||
		!slices.Contains(byID[PlanStarter], FeatureCodeExecution) {
		t.Fatal("paid fallback plans are missing code runs")
	}
}

// TestTokenActionConstantsMatchTheSeededPriceSheet keeps the Go action keys and
// target kinds in step with the rows migration 009 seeds. A constant naming a
// row the migration never inserts resolves to ErrTokenActionUnknown at spend
// time — a wallet that refuses to spend, with nothing in the build to say why.
func TestTokenActionConstantsMatchTheSeededPriceSheet(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/009_platform_defaults_and_cms.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(body)
	for _, priced := range []struct {
		action     string
		targetKind string
	}{
		{entitlementkit.TokenActionProblemUnlock, entitlementkit.TokenTargetProblem},
		{entitlementkit.TokenActionDojoSession, entitlementkit.TokenTargetDojo},
		{entitlementkit.TokenActionTimedAssessment, entitlementkit.TokenTargetAssessment},
		{entitlementkit.TokenActionCodeRun, entitlementkit.TokenTargetRun},
		{entitlementkit.TokenActionDebugTrace, entitlementkit.TokenTargetRun},
	} {
		row := "('" + priced.action + "', '" + priced.targetKind + "', "
		if !strings.Contains(sql, row) {
			t.Errorf("migration 009 seeds no %s row for action %q",
				priced.targetKind, priced.action)
		}
	}
}
