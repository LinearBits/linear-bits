// Package planaccess holds the plan and allowance-period rules every
// entitlement decision shares: Pad's entitlement engine and billing helpers,
// and the embedded Jobs runtime through shared/jobcontract. It is the single
// copy; callers delegate here instead of mirroring it.
package planaccess

import (
	"fmt"
	"slices"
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

type expiryPolicy uint8

const (
	webhookManaged expiryPolicy = iota
	optionalExpiry
	requiredExpiry
)

var subscriptionRules = []struct {
	statuses []string
	expiry   expiryPolicy
}{
	{[]string{"active", "trialing"}, webhookManaged},
	{[]string{"comp"}, optionalExpiry},
	// Dunning keeps access only through the period being collected for.
	// The profiles trigger in migration 347 caps it at 14 days.
	{[]string{"past_due", "unpaid"}, requiredExpiry},
}

// EffectivePlanIDAt returns the plan gating access at now.
func EffectivePlanIDAt(planID, subscriptionStatus string, periodEnd *time.Time, now time.Time) string {
	planID = NormalizePlanID(planID)
	if planID == PlanFree {
		return PlanFree
	}
	status := strings.TrimSpace(strings.ToLower(subscriptionStatus))
	for _, rule := range subscriptionRules {
		if !slices.Contains(rule.statuses, status) {
			continue
		}
		if rule.expiry == webhookManaged || (periodEnd == nil && rule.expiry == optionalExpiry) ||
			(periodEnd != nil && periodEnd.After(now)) {
			return planID
		}
		break
	}
	return PlanFree
}

// SeatStatus is the subscription status a company seat reads as. It is "comp"
// because a seat behaves like one: no Stripe subscription of the member's own,
// and an end date instead of a renewal.
const SeatStatus = "comp"

// SeatLive reports whether a company seat gives Pro at now.
func SeatLive(seatUntil *time.Time, now time.Time) bool {
	return seatUntil != nil && seatUntil.After(now)
}

// WithCompanySeat is the plan a member holds once their company seat is counted.
// Their own plan wins while it gives Pro on its own terms for at least as long,
// so leaving a company never looks like losing a plan they pay for themselves.
func WithCompanySeat(planID, subscriptionStatus string, periodEnd, seatUntil *time.Time, now time.Time) (string, string, *time.Time) {
	if !SeatLive(seatUntil, now) {
		return planID, subscriptionStatus, periodEnd
	}
	if EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, now) == PlanPro {
		switch strings.TrimSpace(strings.ToLower(subscriptionStatus)) {
		case "active", "trialing":
			return planID, subscriptionStatus, periodEnd
		}
		if periodEnd == nil || !periodEnd.Before(*seatUntil) {
			return planID, subscriptionStatus, periodEnd
		}
	}
	until := *seatUntil
	return PlanPro, SeatStatus, &until
}

// CompanySeatSQL checks for a live company seat on profile alias p. The caller
// supplies the 1-based time parameter.
func CompanySeatSQL(nowParam int) string {
	return fmt.Sprintf("(p.company_access_until is not null and p.company_access_until > $%d)", nowParam)
}

// ProfileSubscriptionSQL checks subscription status and expiry for profile
// alias p. The caller supplies the 1-based time parameter and the plan gate.
func ProfileSubscriptionSQL(nowParam int) string {
	future := fmt.Sprintf("p.current_period_end > $%d", nowParam)
	terms := make([]string, 0, len(subscriptionRules))
	for _, rule := range subscriptionRules {
		match := "lower(btrim(coalesce(p.subscription_status, ''))) in ('" + strings.Join(rule.statuses, "', '") + "')"
		expiry := ""
		switch rule.expiry {
		case optionalExpiry:
			expiry = " and (p.current_period_end is null or " + future + ")"
		case requiredExpiry:
			expiry = " and p.current_period_end is not null and " + future
		}
		terms = append(terms, "("+match+expiry+")")
	}
	return "(" + strings.Join(terms, " or ") + ")"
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
