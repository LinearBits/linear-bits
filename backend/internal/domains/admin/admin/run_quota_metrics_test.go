package admin

import (
	"os"
	"strings"
	"testing"
)

func TestRunQuotaMetricsQueryShape(t *testing.T) {
	entBytes, err := os.ReadFile("../../commerce/entitlement/admin_queries.go")
	if err != nil {
		t.Fatal(err)
	}
	q := stripSQLComments(string(entBytes))
	for _, want := range []string{
		"l.meter_key = $2 and l.reason = $3 and l.delta < 0",
		"b.balance <= 0",
	} {
		if !strings.Contains(q, want) {
			t.Errorf("entitlement run quota query is missing %q", want)
		}
	}
	if runQuotaReason != "sandbox_run" {
		t.Fatalf("runQuotaReason = %q; it must match reasonSandboxRun in internal/learning", runQuotaReason)
	}
}

func TestRunQuotaMetricsRequiresADatabase(t *testing.T) {
	h := NewHandler(closedTestDB(), nil, nil, nil, nil)
	runQuotaMetricsCache.reset()
	if _, err := h.runQuotaMetrics(t.Context()); err == nil {
		t.Fatal("expected an error without a database")
	}
}
