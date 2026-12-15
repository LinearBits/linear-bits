// Package planaccess holds the plan and allowance-period rules every
// entitlement decision shares: Pad's entitlement engine and billing helpers,
// and the embedded Jobs runtime through shared/jobcontract. It is the single
// copy; callers delegate here instead of mirroring it.
package planaccess

import (
	"fmt"
	"strings"
	"time"
)

const (
	PlanFree    = "free"
	PlanStarter = "starter"
	PlanPro     = "pro"
)

// NormalizePlanID maps unknown values to free.
func NormalizePlanID(planID string) string {
	switch strings.TrimSpace(strings.ToLower(planID)) {
	case PlanStarter:
		return PlanStarter
	case PlanPro:
		return PlanPro
	default:
		return PlanFree
	}
}

// EffectivePlanIDAt returns the plan gating access at now. "comp" reads
// periodEnd as the admin grant's expiry (none means indefinite) and the dunning
// statuses read it as the end of the period Stripe is still collecting for;
// active and trialing renewals are owned by webhooks and ignore it.
func EffectivePlanIDAt(planID, subscriptionStatus string, periodEnd *time.Time, now time.Time) string {
	planID = NormalizePlanID(planID)
	if planID == PlanFree {
		return PlanFree
	}
	switch strings.TrimSpace(strings.ToLower(subscriptionStatus)) {
	case "active", "trialing":
		return planID
	case "comp":
		if periodEnd != nil && !periodEnd.After(now) {
			return PlanFree
		}
		return planID
	case "past_due", "unpaid":
		// Dunning is not cancellation. Dropping to free on the first failed
		// charge took Pro away mid-cycle while Stripe was still retrying and
		// the customer could still fix their card — from a portal that stays
		// open for exactly these statuses. Access lasts as long as the period
		// being collected for, which the profiles trigger from migration 347
		// caps at 14 days after dunning started: Stripe advances the period
		// on an unpaid renewal, so uncapped it was the whole unpaid period.
		//
		// A missing period end falls back to free: with no deadline there is no
		// bounded grace, and an unbounded one never revokes at all.
		if periodEnd == nil || !periodEnd.After(now) {
			return PlanFree
		}
		return planID
	default:
		return PlanFree
	}
}

// NormalizeAllowancePeriod maps a stored reset_period onto a period
// AllowancePeriodRef can key. billing_cycle meters are granted by the billing
// sync; read as a calendar month they still meter sensibly if a caller asks.
func NormalizeAllowancePeriod(period string) string {
	switch strings.TrimSpace(period) {
	case "day":
		return "day"
	case "week":
		return "week"
	case "month", "billing_cycle":
		return "month"
	default:
		return "never"
	}
}

// AllowancePeriodRef is the claim prefix for now's period and when the next
// one starts. Day refs match the historical "day:2006-01-02" claims.
func AllowancePeriodRef(period string, now time.Time) (ref string, resetsAt *time.Time) {
	now = now.UTC()
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	switch NormalizeAllowancePeriod(period) {
	case "day":
		next := day.AddDate(0, 0, 1)
		return "day:" + day.Format("2006-01-02"), &next
	case "week":
		// ISO weeks start on Monday.
		offset := (int(day.Weekday()) + 6) % 7
		start := day.AddDate(0, 0, -offset)
		next := start.AddDate(0, 0, 7)
		year, week := start.ISOWeek()
		return fmt.Sprintf("week:%04d-W%02d", year, week), &next
	case "month":
		start := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
		next := start.AddDate(0, 1, 0)
		return "month:" + start.Format("2006-01"), &next
	default:
		return "life", nil
	}
}
