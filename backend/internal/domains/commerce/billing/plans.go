// Package billing manages Stripe subscriptions and plan entitlements.
package billing

import (
	"context"
	"sync/atomic"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

var defaultEngine atomic.Pointer[entitlement.Engine]

// SetDefaultEngine routes legacy plan helpers through the entitlement engine.
func SetDefaultEngine(e *entitlement.Engine) {
	defaultEngine.Store(e)
}

// ClearDefaultEngineIf releases an engine owned by a closing service without
// replacing a newer service's engine.
func ClearDefaultEngineIf(e *entitlement.Engine) {
	if e != nil {
		defaultEngine.CompareAndSwap(e, nil)
	}
}

func engineOrNil() *entitlement.Engine {
	return defaultEngine.Load()
}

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
	FeatureDojo             = "dojo"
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
	freePlanDescription    = "The full learning library, reference solutions in every language, Memory Rooms, Doodles, Code Insights, Similarity, and practice saved in this browser, with a daily taste of hosted runs and debug traces, one scheduling link, and one live Canvas board."
	proPlanDescription     = "Your progress, notes, drafts, and plans saved to your account on every device, plus hosted code runs, verified submissions, and debug traces, AI coaching and solution review, more live Canvas boards, guests, and scheduling links, and managed AI Apply."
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
// migration 20261122070000_saved_learning_requires_pro, this list, and
// linear-learn's FALLBACK_PLANS. A DB outage is exactly when a
// visitor is most likely to be reading a plan card and nothing is watching, so
// drift here quietly advertises a product we no longer sell.
// TestDefaultCatalogMirrorsHostedProMigration is the guard.
//
// Only the month price lives here — this list has no cycle rows, so migration
// 179's weekly and yearly cycles are not sold while the DB catalog is
// unavailable. The amount stays here only for entitlement helpers.
//
// Jobs actions still resolve live entitlements from the registry at the API.
func defaultCatalog() []Plan {
	return []Plan{
		{
			ID:          PlanFree,
			Name:        "Free",
			PriceCents:  0,
			Interval:    "month",
			Description: freePlanDescription,
			Features: []string{
				FeatureCanvas,
				FeatureLearn,
				FeatureGames,
				FeatureDojo,
				FeaturePlans,
				FeaturePremiumContent,
				FeatureScheduling,
				FeatureMemorization,
				FeatureExtraSolutions,
				FeatureProblemScenes,
				FeatureDebugTrace,
				FeatureTimedAssessments,
				FeaturePrintablePacks,
				FeatureResumes,
				FeatureJobs,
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
				FeatureGames,
				FeatureDojo,
				FeaturePlans,
				FeaturePremiumContent,
				FeatureScheduling,
				FeatureMemorization,
				FeatureExtraSolutions,
				FeaturePersonalization,
				FeatureProblemScenes,
				FeatureDebugTrace,
				FeatureTimedAssessments,
				FeaturePrintablePacks,
				FeatureResumes,
				FeatureJobs,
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
				FeatureDojo,
				FeaturePlans,
				FeatureResumes,
				FeatureScheduling,
				FeatureJobs,
				FeatureAutoApply,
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
}

// MonthlyApplyCredits is the number of assisted-apply credits granted per
// billing cycle. Kits and cover letters don't consume credits — only the
// assisted "Apply" action (POST .../submit and email apply) does. Free and
// Starter get a small allotment to try it, Pro gets the full monthly quota.
// Uses the *effective* plan, so a lapsed or canceled Pro subscription falls
// back to the free allotment. NOTE: since defaultCatalog() no longer grants
// FeatureAutoApply on linear-pad (that surface lives on linear-pad-jobs now),
// this is only reachable when a custom DB-driven catalog re-enables the
// feature — auto-apply lives on linear-pad-jobs now.
func MonthlyApplyCredits(planID, subscriptionStatus string) int {
	return MonthlyApplyCreditsAt(planID, subscriptionStatus, nil)
}

// MonthlyApplyCreditsAt is MonthlyApplyCredits with an optional comp period end
// so expired comps seed the free allotment rather than Pro's.
func MonthlyApplyCreditsAt(planID, subscriptionStatus string, periodEnd *time.Time) int {
	if e := engineOrNil(); e != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		return e.MonthlyApplyCreditsForPlanAt(ctx, planID, subscriptionStatus, periodEnd)
	}
	switch EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, time.Now().UTC()) {
	case PlanPro:
		return 200
	case PlanStarter, PlanFree:
		return 5
	default:
		return 0
	}
}

// CreditPack describes a one-time purchasable pack of assisted-apply
// credits. PriceID is resolved from config at handler construction time —
// a pack with an empty PriceID is not purchasable (Stripe env unset).
type CreditPack struct {
	ID         string `json:"id"`
	Credits    int    `json:"credits"`
	PriceCents int    `json:"price_cents"`
	PriceID    string `json:"-"`
}

// CreditPackCatalog retains the historical pack mapping for old Stripe data.
// Apply credits are sold by Jobs, not this service.
func CreditPackCatalog(price50 string) []CreditPack {
	return []CreditPack{
		{ID: retiredCreditPackID, Credits: 50, PriceCents: 500, PriceID: price50},
	}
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
