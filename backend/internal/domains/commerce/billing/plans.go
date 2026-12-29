// Package billing manages Stripe subscriptions and plan entitlements.
package billing

import (
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

// Plan IDs stored on profiles.plan_id.
const (
	PlanFree    = planaccess.PlanFree
	PlanStarter = planaccess.PlanStarter
	PlanPro     = planaccess.PlanPro
)

// Feature keys used for gating UI and APIs.
const (
	FeatureCanvas           = "canvas"
	FeatureVideoCreatives   = "video_creatives"
	FeatureLearn            = "learn"
	FeatureGames            = "games"
	FeaturePlans            = "plans"
	FeatureResumes          = "resumes"
	FeatureJobs             = "jobtrace"
	FeatureAutoApply        = "auto_apply"
	FeatureAIResume         = "ai_resume"
	FeatureUnlimitedAI      = "unlimited_ai"
	FeaturePrioritySupport  = "priority_support"
	FeatureNewFeatures      = "new_features"
	FeaturePremiumContent   = "premium_content"
	FeatureProblemScenes    = "problem_scenes"
	FeatureDebugTrace       = "debug_trace"
	FeatureMemorization     = "memorization"
	FeatureExtraSolutions   = "extra_solutions"
	FeatureScheduling       = "scheduling"
	FeaturePrintablePacks   = "printable_packs"
	FeatureTimedAssessments = "timed_assessments"
	FeaturePersonalization  = "personalization"
	FeatureCodeExecution    = "code_execution"
	FeatureCompanyLoops     = "company_loops"
	FeatureDepthRooms       = "depth_rooms"
)

// Plan copy for the DB-outage catalog, kept as constants for parity checks.
const (
	freePlanDescription    = "The full learning library, Python reference solutions, Memory Rooms, Doodles, Code Insights, Similarity, the Free Practice Plan, Junior company playbooks, and practice saved in this browser, with a daily taste of hosted runs, one scheduling link, and one live Canvas board."
	proPlanDescription     = "Your progress, notes, drafts, and plans saved to your account on every device, plus Go and Java solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply."
	starterPlanDescription = "Legacy Starter with hosted execution and live collaboration allowances."
)

// Plan describes a public subscription tier.
type Plan struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	PriceCents  int      `json:"price_cents"`
	Interval    string   `json:"interval"`
	Description string   `json:"description"`
	Features    []string `json:"features"`
	Highlight   bool     `json:"highlight,omitempty"`
}

// defaultCatalog is the built-in plan list (Free / Starter $2 / Pro $17), used
// as the fallback when the DB-backed plan_catalog has not been loaded.
// Catalog() (in plan_catalog.go) prefers the DB-backed cache.
//
// The descriptions are pinned BYTE-IDENTICAL in three places — the owning
// migration 20261220033129_pro_gate_six_features, this list, and
// linear-learn's FALLBACK_PLANS. A DB outage is exactly when a
// visitor is most likely to be reading a plan card and nothing is watching, so
// drift here quietly advertises a product we no longer sell.
// TestDefaultCatalogMirrorsOpenLibraryMigration is the guard.
//
// Only the month price lives here — this list has no cycle rows, so migration
// 179's weekly and yearly cycles are not sold while the DB catalog is
// unavailable. The amount stays here only for entitlement helpers.
//
// Jobs actions still resolve live entitlements from the registry at the API.
func defaultCatalog() []Plan {
	plans := []Plan{
		{
			ID:          PlanFree,
			Name:        "Free",
			PriceCents:  0,
			Interval:    "month",
			Description: freePlanDescription,
			Features: []string{
				FeatureCanvas,
				FeatureLearn,
				FeaturePremiumContent,
				FeatureScheduling,
				FeatureMemorization,
				FeatureProblemScenes,
			},
		},
		{
			ID:          PlanStarter,
			Name:        "Starter",
			PriceCents:  200,
			Interval:    "month",
			Description: starterPlanDescription,
			Features: []string{
				FeatureCanvas,
				FeatureLearn,
				FeaturePremiumContent,
				FeatureScheduling,
				FeatureMemorization,
				FeaturePersonalization,
				FeatureProblemScenes,
				FeatureCodeExecution,
			},
		},
		{
			ID:          PlanPro,
			Name:        "Pro",
			PriceCents:  1700,
			Interval:    "month",
			Description: proPlanDescription,
			Features: []string{
				FeatureCanvas,
				FeatureVideoCreatives,
				FeatureLearn,
				FeatureGames,
				FeaturePlans,
				FeatureScheduling,
				FeaturePrioritySupport,
				FeatureNewFeatures,
				FeaturePremiumContent,
				FeatureProblemScenes,
				FeatureDebugTrace,
				FeatureMemorization,
				FeatureExtraSolutions,
				FeaturePrintablePacks,
				FeatureTimedAssessments,
				FeaturePersonalization,
				FeatureCodeExecution,
				FeatureCompanyLoops,
				FeatureDepthRooms,
			},
			Highlight: true,
		},
	}
	for i := range plans {
		plans[i].Features = append(plans[i].Features, entitlementkit.PlanFeatures(plans[i].ID)...)
	}
	return plans
}

const retiredCreditPackID = "pack_50"

// NormalizePlanID maps unknown values to free.
func NormalizePlanID(planID string) string { return planaccess.NormalizePlanID(planID) }

// EffectivePlanID returns the plan that should gate access.
// Paid features require an active, trialing, or comped subscription; a lapsed or
// canceled subscription falls back to free. "comp" is an admin-granted override
// that keeps the nominal plan's entitlements without Stripe. When a period end
// is known, use EffectivePlanIDAt so expired comps fall back to free.
func EffectivePlanID(planID, subscriptionStatus string) string {
	return EffectivePlanIDAt(planID, subscriptionStatus, nil, time.Now().UTC())
}

// EffectivePlanIDAt is EffectivePlanID with an optional period end; the rule
// lives in shared/planaccess.
func EffectivePlanIDAt(planID, subscriptionStatus string, periodEnd *time.Time, now time.Time) string {
	return planaccess.EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, now)
}
