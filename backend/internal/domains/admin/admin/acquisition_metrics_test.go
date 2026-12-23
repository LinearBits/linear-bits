package admin

import (
	"os"
	"strings"
	"testing"
)

func TestAcquisitionMetricsUseAuthoritativeAccountActivity(t *testing.T) {
	queryBytes, err := os.ReadFile("../../learning/learning/admin_h2_metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	querySrc := string(queryBytes)
	for _, table := range []string{
		"public.problem_submissions",
		"public.problem_attempts",
		"public.problem_progress",
		"public.learning_activity_days",
	} {
		if !strings.Contains(querySrc, table) {
			t.Fatalf("acquisition query is missing %s", table)
		}
	}
	sqlOnly := strings.ReplaceAll(strings.ToLower(querySrc), "analyticsmetricsttl", "")
	if strings.Contains(sqlOnly, "analytics") {
		t.Fatal("retention must not depend on consent-gated browser analytics")
	}
	if strings.Contains(querySrc, "select profile_id, created_at from public.problem_submissions") {
		t.Fatal("submission retention activity must use server-stamped ingested_at")
	}
	srcBytes, err := os.ReadFile("acquisition_metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	compact := strings.Join(strings.Fields(string(srcBytes)+" "+querySrc), " ")
	for _, required := range []string{
		"ProEventTimesByProfiles",
		"EarliestIdentityCreatedAtMap",
		"ListProfilesForMetrics",
		"min(pa.created_at) as recall_at",
		"pa.kind='recall' and pa.detail->>'source'='public_problem'",
		"activated_legacy",
		"activated_days",
	} {
		if !strings.Contains(compact, required) {
			t.Errorf("acquisition metrics missing %q", required)
		}
	}
}

func TestAcquisitionRetentionCountsOnlyClosedWindows(t *testing.T) {
	srcBytes, err := os.ReadFile("acquisition_metrics.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(srcBytes)
	for _, want := range []string{
		"now.AddDate(0, 0, -2)",
		"now.AddDate(0, 0, -8)",
		"now.AddDate(0, 0, -31)",
	} {
		if !strings.Contains(src, want) {
			t.Errorf("acquisition retention missing closed window cutoff %q", want)
		}
	}
}

func TestMetricRate(t *testing.T) {
	if got := metricRate(3, 4); got != 0.75 {
		t.Fatalf("metricRate(3, 4) = %v", got)
	}
	if got := metricRate(1, 0); got != 0 {
		t.Fatalf("empty cohort rate = %v", got)
	}
}
