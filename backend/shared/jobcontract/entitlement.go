package jobcontract

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/config"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

const (
	FlagAIResume  = "ai_resume"
	FlagAutoApply = "auto_apply"
	FlagJobtrace  = "jobtrace"
	FlagResumes   = "resumes"

	MeterJobApplies         = "job_applies"
	MeterSavedSearches      = "saved_searches"
	MeterSemanticMatches    = "semantic_matches"
	MeterHostedResumeDrafts = "hosted_resume_drafts"
	MeterTrackedJobs        = "tracked_jobs"

	RuleSourcePlan = "plan"
	Unlimited      = -1
)

// ErrAllowanceUnavailable signals that a metered allowance could not be read or debited.
var ErrAllowanceUnavailable = errors.New("allowance unavailable")

// Allowance is one viewer's standing against one metered entitlement limit.
type Allowance struct {
	Key       string     `json:"key"`
	Unlimited bool       `json:"unlimited"`
	Limit     int        `json:"limit"`
	Remaining int        `json:"remaining"`
	Period    string     `json:"period"`
	ResetsAt  *time.Time `json:"resets_at,omitempty"`
	ChargedAt time.Time  `json:"-"`
	Replayed  bool       `json:"-"`
}

// Body returns the JSON wire representation of an allowance.
func (a Allowance) Body() map[string]any {
	if a.Unlimited {
		return map[string]any{"key": a.Key, "unlimited": true}
	}
	body := map[string]any{
		"key":       a.Key,
		"unlimited": false,
		"limit":     a.Limit,
		"remaining": a.Remaining,
		"period":    a.Period,
	}
	if a.ResetsAt != nil {
		body["resets_at"] = *a.ResetsAt
	}
	return body
}

// ResolveOptions identifies the viewer and plan context for entitlement lookups.
type ResolveOptions struct {
	ProfileID          string
	PlanID             string
	SubscriptionStatus string
	CurrentPeriodEnd   *time.Time
	IsAdmin            bool
}

// EntitlementEngine is the slice of Pad's entitlement engine required by Jobs.
type EntitlementEngine interface {
	Require(ctx context.Context, opts ResolveOptions, flag string) (int, string)
	MeterLimit(ctx context.Context, opts ResolveOptions, meterKey string) int
	MonthlyApplyCredits(ctx context.Context, opts ResolveOptions) int
	GrantedByAnyPlan(ctx context.Context, flag string) bool
	AllowanceFor(ctx context.Context, opts ResolveOptions, meterKey string, now time.Time) (Allowance, bool, error)
	SpendAllowance(ctx context.Context, opts ResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (allowance Allowance, allowed bool, known bool, err error)
	Refund(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error)
	LimitReachedBody(a Allowance, feature string) map[string]any
}

// Bypass reports whether entitlement restrictions are bypassed for opts (staff
// accounts or local dev-unlock builds). The dev unlock is the host's
// (entitlement.DevUnlockActive): BILLING_DEV_UNLOCK on an explicitly
// development runtime, never production or Railway. Gating on APP_ENV alone
// armed it on a Railway deploy whose APP_ENV was unset or "prod", and
// ignored the documented BILLING_DEV_UNLOCK locally.
func Bypass(opts ResolveOptions) bool {
	if opts.IsAdmin {
		return true
	}
	if config.IsProduction() || !config.IsDevelopment() {
		return false
	}
	raw := strings.ToLower(config.String("DEV_UNLOCK_ALL"))
	return config.Enabled("BILLING_DEV_UNLOCK") || raw == "1" || raw == "true" || raw == "yes"
}

// EffectivePlanIDAt is the host's plan rule (shared/planaccess), so hosted
// draft and credit checks behave identically across host and Jobs.
func EffectivePlanIDAt(planID, subscriptionStatus string, periodEnd *time.Time, now time.Time) string {
	return planaccess.EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, now)
}

// AllowancePeriodRef returns the claim period key and reset timestamp for
// period at now, using the host's rule (shared/planaccess).
func AllowancePeriodRef(period string, now time.Time) (ref string, resetsAt *time.Time) {
	return planaccess.AllowancePeriodRef(period, now)
}
