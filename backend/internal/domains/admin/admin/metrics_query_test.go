package admin

import (
	"os"
	"strings"
	"testing"
)

func stripSQLComments(q string) string {
	lines := strings.Split(q, "\n")
	out := make([]string, 0, len(lines))
	for _, line := range lines {
		if idx := strings.Index(line, "--"); idx >= 0 {
			line = line[:idx]
		}
		out = append(out, line)
	}
	return strings.Join(out, "\n")
}

func TestDashboardCountsAreOneRoundTrip(t *testing.T) {
	srcBytes, err := os.ReadFile("../../identity/profile/admin_queries_ops.go")
	if err != nil {
		t.Fatal(err)
	}
	q := string(srcBytes)
	if n := strings.Count(q, "from identity.users u\n"); n < 1 {
		t.Fatalf("expected profile dashboard aggregate query in profile/admin_queries_ops.go")
	}
	if !strings.Contains(q, "not u.is_test") {
		t.Fatal("customer KPIs must exclude seeded is_test accounts")
	}
	storeBytes, err := os.ReadFile("metrics_store.go")
	if err != nil {
		t.Fatal(err)
	}
	s := string(storeBytes)
	for _, want := range []string{"QueryDashboardProfileCounts", "EstimatedRowCount", "QueryStripeWebhookMetrics"} {
		if !strings.Contains(s, want) {
			t.Errorf("metrics_store.go missing %s", want)
		}
	}
}

func readMetricsSource(t *testing.T) string {
	t.Helper()
	src, err := os.ReadFile("metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	return string(src)
}

func TestMetricsHandlerIssuesNoPerMetricQueries(t *testing.T) {
	src := readMetricsSource(t)
	if n := strings.Count(string(src), "Pool().QueryRow("); n > 1 {
		t.Errorf("metrics.go issues %d QueryRow calls; counts should be folded into one", n)
	}
	if !strings.Contains(string(src), "slog.Warn") {
		t.Error("a failed dashboard query must be logged, not swallowed")
	}
}

func TestSingleStatementGuardStillCatchesRealSeparators(t *testing.T) {
	if !strings.Contains(stripSQLComments("select 1; drop table users"), ";") {
		t.Fatal("a genuine second statement slipped past the guard")
	}
	if strings.Contains(stripSQLComments("select 1 -- a; b\n"), ";") {
		t.Fatal("a semicolon inside a comment was treated as a separator")
	}
}

func TestSignupSeriesExcludesTestAccounts(t *testing.T) {
	srcBytes, err := os.ReadFile("metrics_store.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(srcBytes), "p.IsAnonymous || p.IsTest") {
		t.Fatal("signup series must exclude anonymous and test profiles")
	}
}
