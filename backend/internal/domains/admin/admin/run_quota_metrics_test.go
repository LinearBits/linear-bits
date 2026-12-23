package admin

import (
	"strings"
	"testing"
)

// The funnel is one statement over the members population: test accounts and
// guests must not inflate it, and the dashboard poll must not fan out.
func TestRunQuotaMetricsQueryShape(t *testing.T) {
	q := stripSQLComments(runQuotaMetricsQuery)
	if strings.Contains(q, ";") {
		t.Fatal("run quota metrics must be a single statement")
	}
	for _, want := range []string{
		"not p.is_anonymous and not p.is_test",
		"l.meter_key = $1 and l.reason = $2 and l.delta < 0",
		"b.balance <= 0",
		"e.status in ('trialing', 'active', 'comp')",
	} {
		if !strings.Contains(q, want) {
			t.Errorf("run quota metrics query is missing %q", want)
		}
	}
	if runQuotaReason != "sandbox_run" {
		t.Fatalf("runQuotaReason = %q; it must match reasonSandboxRun in internal/learning", runQuotaReason)
	}
}

// Without a database the funnel reports an error, never zeros an operator
// would read as "nobody runs code".
func TestRunQuotaMetricsRequiresADatabase(t *testing.T) {
	h := NewHandler(closedTestDB(), nil, nil, nil, nil)
	runQuotaMetricsCache.reset()
	if _, err := h.runQuotaMetrics(t.Context()); err == nil {
		t.Fatal("expected an error without a database")
	}
}
