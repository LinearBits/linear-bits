package learning

import (
	"strconv"
	"testing"
	"time"
)

func at(day int) time.Time {
	return time.Date(2026, 1, day, 0, 0, 0, 0, time.UTC)
}

// makeOutcomes builds a cohort of learners for an A->B edge. `n` learners do A
// (successfully) before B; of those, `withOK` succeed at B. `m` learners do B
// without A first; of those `withoutOK` succeed.
func edgeCohort(n, withOK, m, withoutOK int) []AttemptOutcome {
	var out []AttemptOutcome
	id := 0
	add := func(profile, item string, first time.Time, correct bool) {
		var fc *time.Time
		if correct {
			t := first
			fc = &t
		}
		out = append(out, AttemptOutcome{ProfileID: profile, ProblemID: item, FirstAt: first, EverCorrect: correct, FirstCorrectAt: fc})
	}
	for i := 0; i < n; i++ {
		p := "w" + strconv.Itoa(id)
		id++
		add(p, "A", at(1), true)       // completed A on day 1
		add(p, "B", at(5), i < withOK) // attempted B on day 5
	}
	for i := 0; i < m; i++ {
		p := "x" + strconv.Itoa(id)
		id++
		add(p, "B", at(3), i < withoutOK) // B without A
	}
	return out
}

func TestAuditPrereqGraphSupportedEdge(t *testing.T) {
	// Prereq clearly helps: 90% success with A first vs 30% without.
	outcomes := edgeCohort(20, 18, 20, 6)
	report := auditPrereqGraph([]PrereqEdge{{ItemID: "B", PrereqID: "A"}}, outcomes)
	if len(report.Edges) != 1 {
		t.Fatalf("want 1 edge, got %d", len(report.Edges))
	}
	e := report.Edges[0]
	if e.Verdict != "supported" {
		t.Fatalf("expected supported, got %s (lift %.2f)", e.Verdict, e.Lift)
	}
	if e.Lift <= prereqWeakLiftThreshold {
		t.Fatalf("expected positive lift, got %.2f", e.Lift)
	}
}

func TestAuditPrereqGraphWeakEdge(t *testing.T) {
	// Prereq barely changes success (50% vs 48%): weak.
	outcomes := edgeCohort(20, 10, 20, 10)
	report := auditPrereqGraph([]PrereqEdge{{ItemID: "B", PrereqID: "A"}}, outcomes)
	if report.Edges[0].Verdict != "weak" {
		t.Fatalf("expected weak, got %s (lift %.2f)", report.Edges[0].Verdict, report.Edges[0].Lift)
	}
	if report.WeakCount != 1 {
		t.Fatalf("expected weakCount 1, got %d", report.WeakCount)
	}
}

func TestAuditPrereqGraphInsufficientData(t *testing.T) {
	outcomes := edgeCohort(3, 3, 3, 1) // both cohorts below the sample floor
	report := auditPrereqGraph([]PrereqEdge{{ItemID: "B", PrereqID: "A"}}, outcomes)
	if report.Edges[0].Verdict != "insufficient_data" {
		t.Fatalf("expected insufficient_data, got %s", report.Edges[0].Verdict)
	}
}

func TestAuditPrereqGraphSuggestsMissingEdge(t *testing.T) {
	// A strongly predicts B success but is NOT authored -> should be suggested.
	outcomes := edgeCohort(20, 18, 20, 4)
	report := auditPrereqGraph(nil, outcomes)
	found := false
	for _, s := range report.Suggestions {
		if s.ItemID == "B" && s.PrereqID == "A" {
			found = true
			if s.Lift < prereqSuggestLiftThreshold {
				t.Fatalf("suggestion lift too low: %.2f", s.Lift)
			}
		}
	}
	if !found {
		t.Fatalf("expected a B<-A suggestion, got %+v", report.Suggestions)
	}
}

func TestAuditPrereqGraphDoesNotSuggestAuthored(t *testing.T) {
	outcomes := edgeCohort(20, 18, 20, 4)
	report := auditPrereqGraph([]PrereqEdge{{ItemID: "B", PrereqID: "A"}}, outcomes)
	for _, s := range report.Suggestions {
		if s.ItemID == "B" && s.PrereqID == "A" {
			t.Fatalf("authored edge should not be suggested")
		}
	}
}
