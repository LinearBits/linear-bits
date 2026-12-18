package admin

import (
	"os"
	"strings"
	"testing"
)

// TestDashboardCountsAreOneRoundTrip guards the dashboard timeout: the KPI
// counts used to be ~18 sequential count(*) statements, each a full round trip
// against the largest tables, under a single request deadline.
// stripSQLComments removes `-- …` line comments so the single-statement check
// examines SQL rather than prose. A semicolon inside a comment cannot start a
// second statement, and the naive Contains check fired twice on ordinary
// punctuation in an explanatory comment — which trains people to reword their
// comments instead of trusting the guard.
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
	q := dashCountsQuery
	if strings.Contains(stripSQLComments(q), ";") {
		t.Fatalf("counts must be a single statement: %q", q)
	}
	if !strings.HasPrefix(strings.TrimSpace(q), "select") {
		t.Fatalf("counts query should be one select: %q", q)
	}
	// Jobs KPIs are literal zeros here and filled via overlayJobsDashboardMetrics
	// from linear-pad-jobs; profile counts and page counts each run in one pass.
	if n := strings.Count(q, "(select"); n < 9 {
		t.Fatalf("counts query folds only %d metrics; expected the pad KPI set", n)
	}
	if n := strings.Count(q, "from public.profiles"); n != 1 {
		t.Fatalf("counts query should scan public.profiles once, got %d", n)
	}
	if n := strings.Count(q, "from public.pages"); n != 1 {
		t.Fatalf("counts query should scan public.pages once, got %d", n)
	}
	if !strings.Contains(q, "not is_test") {
		t.Fatal("customer KPIs must exclude seeded is_test accounts")
	}
	for _, alias := range []string{
		"users_total", "users_new7d", "users_prev7d", "admins",
		"starter", "pro", "courses", "problems", "items",
		"companies", "active_jobs", "applications",
		"pages_total", "pages_published", "audit_rows", "achievements",
		"poll_stale_minutes", "webhook_lag_seconds",
	} {
		if !strings.Contains(q, alias) {
			t.Errorf("counts query is missing %s", alias)
		}
	}
}

// TestMetricsHandlerIssuesNoPerMetricQueries pins the fix in place: one counts
// round trip plus the sparkline and the latency probe, nothing per metric.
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

// The guard must still catch a real statement separator, not just any semicolon.
func TestSingleStatementGuardStillCatchesRealSeparators(t *testing.T) {
	if !strings.Contains(stripSQLComments("select 1; drop table users"), ";") {
		t.Fatal("a genuine second statement slipped past the guard")
	}
	if strings.Contains(stripSQLComments("select 1 -- a; b\n"), ";") {
		t.Fatal("a semicolon inside a comment was treated as a separator")
	}
}

// The sparkline sits under the "New 7d" tile and must count the same
// population: a burst of seeded QA accounts spiked the trend while the tile,
// which excludes them, stayed flat.
func TestSignupSeriesExcludesTestAccounts(t *testing.T) {
	q := stripSQLComments(signupSeriesQuery)
	for _, filter := range []string{"is_anonymous = false", "not is_test"} {
		if !strings.Contains(q, filter) {
			t.Errorf("signup series is missing %q", filter)
		}
	}
}
