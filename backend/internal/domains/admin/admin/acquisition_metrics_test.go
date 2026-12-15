package admin

import (
	"strings"
	"testing"
)

func TestAcquisitionMetricsUseAuthoritativeAccountActivity(t *testing.T) {
	for _, table := range []string{
		"public.problem_submissions",
		"public.problem_attempts",
		"public.problem_progress",
		"billing.subscription_events",
	} {
		if !strings.Contains(acquisitionMetricsQuery, table) {
			t.Fatalf("acquisition query is missing %s", table)
		}
	}
	if strings.Contains(strings.ToLower(acquisitionMetricsQuery), "analytics") {
		t.Fatal("retention must not depend on consent-gated browser analytics")
	}
	compact := strings.Join(strings.Fields(acquisitionMetricsQuery), " ")
	for _, required := range []string{
		"coalesce(p.registered_at, min(ai.created_at), p.created_at) as account_created_at",
		"min(pa.created_at) as recall_at",
		"pa.kind='recall' and pa.detail->>'source'='public_problem'",
		"s.profile_id, s.problem_id, s.ingested_at as first_run_at",
		"join account_created a on a.profile_id=s.profile_id where s.ingested_at >= a.account_created_at",
		"join public_recall pr on pr.profile_id=a.profile_id and pr.problem_id=r.problem_id",
		"pr.recall_at <= a.account_created_at",
		"r.first_run_at <= a.account_created_at+interval '24 hours'",
	} {
		if !strings.Contains(compact, required) {
			t.Errorf("activation sequence is missing %q", required)
		}
	}
	if strings.Contains(compact, "pa.created_at <= r.first_run_at") {
		t.Fatal("activation still accepts a public recall completed after account creation")
	}
	if strings.Contains(compact, "select profile_id, created_at from public.problem_submissions") {
		t.Fatal("submission retention activity must use server-stamped ingested_at")
	}
	// Migration 281: a Free member activates by walking the onboarding room,
	// answering a public recall, or spending a sandbox run within a day of
	// signing up — the legacy judged-submission sequence stays for older cohorts.
	for _, required := range []string{
		"join public.learning_activity_days d on d.profile_id=a.profile_id",
		"d.first_at <= a.account_created_at+interval '24 hours'",
		"select profile_id, activated_at from activated_legacy union all select profile_id, activated_at from activated_days",
		"select profile_id, first_at from public.learning_activity_days",
		"count(distinct date_trunc('day', x.created_at)) as days",
		"where days between 3 and 5",
	} {
		if !strings.Contains(compact, required) {
			t.Errorf("activation (281) is missing %q", required)
		}
	}
	if !strings.Contains(acquisitionMetricsQuery, "activated_free") {
		t.Fatal("Free-to-Pro conversion must exclude learners already on Pro at activation")
	}
	if strings.Count(acquisitionMetricsQuery, "not p.is_test") < 2 {
		t.Fatal("signup and paid-retention cohorts must both exclude test profiles")
	}
	for _, day := range []string{"'1 day'", "'7 days'", "'30 days'"} {
		if !strings.Contains(acquisitionMetricsQuery, day) {
			t.Fatalf("acquisition query is missing the %s cohort", day)
		}
	}
}

// Dn retention looks for activity in [n, n+1) days after activation, so only
// members for whom that whole day has passed may be in the denominator.
func TestAcquisitionRetentionCountsOnlyClosedWindows(t *testing.T) {
	compact := strings.Join(strings.Fields(stripSQLComments(acquisitionMetricsQuery)), " ")
	for _, c := range []struct{ start, end, eligible string }{
		{"'1 day'", "'2 days'", "activated_at <= now()-interval '2 days'"},
		{"'7 days'", "'8 days'", "activated_at <= now()-interval '8 days'"},
		{"'30 days'", "'31 days'", "activated_at <= now()-interval '31 days'"},
		{"'30 days'", "'31 days'", "paid_at <= now()-interval '31 days'"},
	} {
		if got := strings.Count(compact, c.eligible); got != 2 {
			t.Errorf("window [%s, %s): %q appears %d times, want in both eligible and retained", c.start, c.end, c.eligible, got)
		}
	}
	for _, open := range []string{
		"activated_at <= now()-interval '1 day'",
		"activated_at <= now()-interval '7 days'",
		"activated_at <= now()-interval '30 days'",
		"paid_at <= now()-interval '30 days'",
	} {
		if strings.Contains(compact, open) {
			t.Errorf("eligibility %q admits members whose retention day has not ended", open)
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
