package admin

import (
	"os"
	"strings"
	"testing"
)

func TestFunnelMetricsQueryShape(t *testing.T) {
	srcBytes, err := os.ReadFile("../../commerce/billing/admin_analytics.go")
	if err != nil {
		t.Fatal(err)
	}
	q := stripSQLComments(string(srcBytes))
	if strings.Contains(strings.ToLower(q), "analytics") {
		t.Fatal("the funnel must not depend on consent-gated browser analytics")
	}
	for _, want := range []string{
		"from billing.checkout_starts c",
		"e.status in ('trialing', 'active', 'comp')",
		"e.status <> 'cancel_intent'",
		"e.previous_status in ('active', 'trialing', 'comp', 'past_due', 'unpaid')",
		"or e.previous_plan in ('pro', 'starter')",
		"e.status = 'cancel_intent'",
	} {
		if !strings.Contains(q, want) {
			t.Errorf("funnel billing query is missing %q", want)
		}
	}
	if strings.Count(q, "or e.previous_plan in ('pro', 'starter')") < 2 {
		t.Error("the paying base and cancellations must match a cancellation row by previous_plan")
	}
}

func TestFunnelMetricsRequireADatabase(t *testing.T) {
	h := NewHandler(closedTestDB(), nil, nil, nil, nil)
	funnelMetricsCache.reset()
	if _, err := h.funnelMetrics(t.Context()); err == nil {
		t.Fatal("expected an error without a database")
	}
}
