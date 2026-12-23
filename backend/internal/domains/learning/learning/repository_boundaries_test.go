package learning

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"
)

func TestAwardXPRejectsValuesThatCannotMatchTheLedgerConstraint(t *testing.T) {
	_, err := (&Repository{}).AwardXP(
		context.Background(),
		"0198d63e-3ff6-7d28-a21f-041f4263d721",
		time.Now(),
		"test",
		maxLearningXPAward+1,
	)
	if !errors.Is(err, errLearningXPAwardTooLarge) {
		t.Fatalf("oversized XP error = %v", err)
	}
}

func TestBoundedRepositoryLimitCannotWrapAnInt4(t *testing.T) {
	for _, test := range []struct {
		limit int
		max   int
		want  int32
	}{
		{limit: 0, max: 5000, want: 5000},
		{limit: -1, max: 5000, want: 5000},
		{limit: 20, max: 5000, want: 20},
		{limit: int(^uint(0) >> 1), max: 5000, want: 5000},
	} {
		if got := boundedRepositoryLimit(test.limit, test.max); got != test.want {
			t.Fatalf("boundedRepositoryLimit(%d, %d) = %d, want %d", test.limit, test.max, got, test.want)
		}
	}
}

func TestActivityDayIdentityIsDeterministicAndRequiresARealCalendarDate(t *testing.T) {
	owner := "0198d63e-3ff6-7d28-a21f-041f4263d721"
	first := activityDayUUID(owner, "2026-08-07")
	second := activityDayUUID(owner, "2026-08-07")
	if first.Bytes != second.Bytes {
		t.Fatal("same owner and day produced different activity ids")
	}
	if !validActivityDay("2024-02-29") {
		t.Fatal("valid leap day was rejected")
	}
	for _, day := range []string{"2026-02-29", "2026-13-01", "2026-00-10", "not-a-day"} {
		if validActivityDay(day) {
			t.Fatalf("invalid calendar day %q was accepted", day)
		}
	}
}

func TestSkillMasteryReadsProjectedEvidence(t *testing.T) {
	for _, required := range []string{
		"from public.learning_skill_evidence",
		"where profile_id = $1 and created_at >= $3",
		"round(avg(score))",
		"cross join lateral",
		"order by evidence.score asc, evidence.created_at desc",
	} {
		if !strings.Contains(skillMasterySQL, required) {
			t.Fatalf("skill mastery query is missing %q", required)
		}
	}
	for _, forbidden := range []string{"problem_attempts", "jsonb_array_elements", "array_agg", "#>>"} {
		if strings.Contains(skillMasterySQL, forbidden) {
			t.Fatalf("skill mastery query still reads raw JSONB evidence via %q", forbidden)
		}
	}
}

func TestPublishedCatalogItemIDsRejectsArchivedProblems(t *testing.T) {
	b, err := os.ReadFile("../content/ownership_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(b)
	idx := strings.Index(src, "func (r *Repository) PublishedCatalogItemIDs")
	if idx < 0 {
		t.Fatal("PublishedCatalogItemIDs not found in content/ownership_ports.go")
	}
	query := src[idx:]
	for _, required := range []string{
		"left join public.problems p",
		"p.id is not null",
		"p.archived_at is null",
	} {
		if !strings.Contains(query, required) {
			t.Fatalf("published catalog item query is missing %q", required)
		}
	}
}
