package admin

import (
	"strings"
	"testing"
)

// The funnel is server facts only, excludes test accounts at every step, and
// never reads consent-gated browser analytics.
func TestFunnelMetricsQueryShape(t *testing.T) {
	q := stripSQLComments(funnelMetricsQuery)
	if strings.Contains(q, ";") {
		t.Fatal("funnel metrics must be a single statement")
	}
	if strings.Contains(strings.ToLower(q), "analytics") {
		t.Fatal("the funnel must not depend on consent-gated browser analytics")
	}
	for _, want := range []string{
		"not p.is_anonymous and not p.is_test",
		"d.first_at <= s.created_at + interval '24 hours'",
		"from billing.checkout_starts c",
		"e.status in ('trialing', 'active', 'comp')",
		"e.status <> 'cancel_intent'",
		"e.previous_status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')",
	} {
		if !strings.Contains(q, want) {
			t.Errorf("funnel query is missing %q", want)
		}
	}
	// The webhook's cancellation row carries plan_id 'free' and the paid plan in
	// previous_plan; both the paying base and the churn count must read it.
	if strings.Count(q, "or e.previous_plan in ('pro', 'starter')") < 2 {
		t.Error("the paying base and cancellations must match a cancellation row by previous_plan")
	}
	if strings.Count(q, "not p.is_test") < 3 {
		t.Error("signups, the paying base, and cancellations must each exclude test profiles")
	}
	// Churn divides by the paying base at the window's start, so it may only
	// count cancellations from that base (a trial started and canceled inside
	// the window read as 12 of 2 paying).
	_, canceled, _ := strings.Cut(q, "canceled_in_window as (")
	canceled, _, _ = strings.Cut(canceled, "\n)")
	if !strings.Contains(canceled, "join latest_before_window base on base.profile_id = e.profile_id") {
		t.Error("cancellations must be limited to the paying base at the window's start")
	}
	if !strings.Contains(stripSQLComments(funnelCancelReasonsQuery), "e.status = 'cancel_intent'") {
		t.Error("cancel reasons must come from recorded intents only")
	}
}

func TestFunnelMetricsRequireADatabase(t *testing.T) {
	h := NewHandler(closedTestDB(), nil, nil, nil, nil)
	funnelMetricsCache.reset()
	if _, err := h.funnelMetrics(t.Context()); err == nil {
		t.Fatal("expected an error without a database")
	}
}
