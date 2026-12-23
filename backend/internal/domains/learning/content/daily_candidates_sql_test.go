package content

import (
	"strings"
	"testing"
)

func TestDailyPoolsRequirePublicCatalogVisibility(t *testing.T) {
	for name, query := range map[string]string{
		"positional": positionalDailyCandidatesSQL,
		"curated":    curatedDailyCandidatesSQL,
	} {
		t.Run(name, func(t *testing.T) {
			for _, required := range []string{
				"c.archived_at is null",
				"t.archived_at is null",
				"problem.archived_at is null",
				"i.published_at is not null",
				"i.archived_at is null",
				"i.kind = 'problem'",
			} {
				if !strings.Contains(query, required) {
					t.Fatalf("daily pool query is missing %q: %s", required, query)
				}
			}
			if strings.Contains(query, "limit ") {
				t.Fatalf("daily pool query is cut before its paywalled items are dropped: %s", query)
			}
		})
	}
	if !strings.Contains(curatedDailyCandidatesSQL, "select distinct i.id") {
		t.Fatalf("curated daily pool does not deduplicate authored ids: %s", curatedDailyCandidatesSQL)
	}
}

func TestDailyPoolSiblingPaywallsRequirePublicPlacement(t *testing.T) {
	for _, required := range []string{
		"placement.problem_id = any($1::text[])",
		"join public.courses placement_course",
		"placement_course.archived_at is null",
		"left join public.topics placement_topic",
		"placement_topic.course_id = placement.course_id",
		"placement_topic.archived_at is null",
		"(placement.topic_id is null or placement_topic.id is not null)",
	} {
		if !strings.Contains(liveProblemPlacementsSQL, required) {
			t.Fatalf("daily pool sibling-paywall query is missing %q: %s", required, liveProblemPlacementsSQL)
		}
	}
}
