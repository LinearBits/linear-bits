package entitlement

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// UsageLimitSurface tells the admin console what a meter actually limits and
// whether this service enforces it, so an operator never tunes a number that
// nothing reads.
type UsageLimitSurface struct {
	Surface  string
	Enforced bool
	// Countable meters cap things a member owns (a standing count, no reset),
	// rather than things they use per period.
	Countable bool
}

var usageLimitSurfaces = map[string]UsageLimitSurface{
	entitlementkit.MeterSandboxRuns: {
		Surface:  "Hosted Run, Run All, and verified Submit (POST /api/learning/run-token) share this allowance.",
		Enforced: true,
	},
	entitlementkit.MeterDebugTraces: {
		Surface:  "Hosted debug traces (POST /api/learning/run-token) have their own allowance.",
		Enforced: true,
	},
	entitlementkit.MeterAIRequests: {
		Surface:  "AI coach replies (/api/learning/ai). Pro uses its allowance; above 0 on Free opens a coach taster without Pro.",
		Enforced: true,
	},
	entitlementkit.MeterBookingLinks: {
		Surface:   "Active scheduling links an owner publishes (Scheduling → event types). Links kept after a downgrade stay live; new ones are refused.",
		Enforced:  true,
		Countable: true,
	},
	entitlementkit.MeterPrintablePacks: {
		Surface:  "Print / save-as-PDF study packs from plans. Re-printing the same pack in one period is free.",
		Enforced: true,
	},
	entitlementkit.MeterTimedAssessments: {
		Surface:  "Starting a timed mock assessment. Restarting the same plan in one period is free.",
		Enforced: true,
	},
	entitlementkit.MeterInterviewBoards: {
		Surface:   "Active interview and collaboration boards, including those linked to personal rooms or bookings. Ending a board frees the slot.",
		Enforced:  true,
		Countable: true,
	},
	entitlementkit.MeterLearnTokens: {
		Surface:  "Learn token wallet. Spent only by active token prices (Billing Catalog → Token prices).",
		Enforced: true,
	},
	entitlementkit.MeterBoardGuests: {
		Surface:   "Guests a host approves into one interview or study board. Kicking a guest frees the seat; the relay's 10-seat room still caps every plan.",
		Enforced:  true,
		Countable: true,
	},
	entitlementkit.MeterCertificateClaims: {
		Surface:  "Claiming a certification award. Pro is unlimited; above 0 on Free claims without Pro. Re-claiming the same award in one period is free.",
		Enforced: true,
	},
	entitlementkit.MeterStreakFreezes: {
		Surface:   "Monthly streak-freeze shields counted in the learner's local calendar month (/api/learning/streak-freezes). Free defaults to 1/mo, Pro to 4/mo.",
		Enforced:  true,
		Countable: true,
	},
	entitlementkit.MeterJobApplies:         {Surface: "Jobs service: auto-apply credits (granted per billing cycle by Stripe sync)."},
	entitlementkit.MeterResumeSlots:        {Surface: "Jobs service: stored resumes.", Countable: true},
	entitlementkit.MeterResumeExports:      {Surface: "Jobs service: resume exports."},
	entitlementkit.MeterHostedResumeDrafts: {Surface: "Jobs: hosted job-specific résumé drafts, when the pilot is enabled.", Enforced: true},
	entitlementkit.MeterSemanticMatches:    {Surface: "Jobs service: semantic job matches."},
	entitlementkit.MeterSavedSearches:      {Surface: "Jobs service: saved job searches.", Countable: true},
}

// UsageLimitSurfaceFor describes meterKey for the admin console. Unknown
// meters read as not enforced.
func UsageLimitSurfaceFor(meterKey string) UsageLimitSurface {
	return usageLimitSurfaces[meterKey]
}

// UpgradePlanFor is the cheapest sold plan whose allowance for meterKey beats
// current — the plan a "limit reached" prompt should name. Starter is not sold,
// so it is never offered; Pro is the answer when the catalog cannot say, and ""
// when it can and no sold plan lifts the limit (a Pro member at Pro's cap must
// not be told to upgrade to Pro; the client shows the refill time instead).
func (e *Engine) UpgradePlanFor(meterKey string, current int) string {
	if e == nil || e.Registry == nil {
		return planPro
	}
	snap, _ := e.Registry.Snapshot(context.Background())
	if snap == nil {
		return planPro
	}
	for _, pid := range []string{planPro} {
		for _, rule := range snap.GrantRules {
			if rule.SourceKind != RuleSourcePlan || rule.SourceID != pid ||
				rule.EntitlementKey != meterKey || rule.ContentRefType != "" || rule.ContentRefID != "" {
				continue
			}
			if rule.Amount == nil || *rule.Amount == entitlementkit.Unlimited || *rule.Amount > current {
				return pid
			}
		}
	}
	return ""
}
