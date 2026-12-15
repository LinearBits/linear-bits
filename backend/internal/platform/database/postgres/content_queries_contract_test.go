package postgres

import (
	"strings"
	"testing"
)

func TestPublicContentQueriesHideDraftsAndEmptyAuthoringShells(t *testing.T) {
	queries := strings.ToLower(
		contentCourses + contentTopics + contentItems + publicContentItemByID + contentProblemByID,
	)
	for _, required := range []string{
		"i.published_at is not null",
		"i.published_at is not null\n  and",
		"where i.course_id = c.id",
		"where i.topic_id = t.id",
		"where i.problem_id = p.id",
	} {
		if !strings.Contains(queries, required) {
			t.Fatalf("public content queries are missing draft guard %q", required)
		}
	}
}

func TestPublicItemQueryRequiresActiveParents(t *testing.T) {
	query := strings.ToLower(publicContentItemByID)
	for _, required := range []string{
		"join public.courses c",
		"c.archived_at is null",
		"left join public.topics t",
		"t.course_id = i.course_id",
		"t.archived_at is null",
		"i.published_at is not null",
		"i.archived_at is null",
		"p.archived_at is null",
	} {
		if !strings.Contains(query, required) {
			t.Fatalf("public item query is missing parent/publication guard %q", required)
		}
	}
}

// TestSessionCandidatePoolMirrorsPublicVisibility guards that the generator's
// candidate pool is scoped like the public catalog (ContentCourses /
// ContentTopics): a live problem under a live topic and course. A draft must
// never surface an item the learner cannot open in the catalog.
func TestSessionCandidatePoolMirrorsPublicVisibility(t *testing.T) {
	query := strings.ToLower(listSessionCandidateItems)
	for _, required := range []string{
		"join public.problems p on p.id = i.problem_id and p.archived_at is null",
		"join public.topics t on t.id = i.topic_id and t.archived_at is null",
		"join public.courses c on c.id = i.course_id and c.archived_at is null",
		"i.kind = 'problem'",
		"i.archived_at is null",
		"i.published_at is not null",
		"i.topic_id is not null",
	} {
		if !strings.Contains(query, required) {
			t.Fatalf("session candidate query is missing visibility guard %q", required)
		}
	}
}

func TestItemWritesForceQuizPassPctToHundred(t *testing.T) {
	upsert := strings.ToLower(upsertItem)
	for _, required := range []string{
		"case when coalesce(",
		"= 'quiz' then 100 else",
		"pass_pct = case when excluded.kind = 'quiz' then 100 else excluded.pass_pct end",
	} {
		if !strings.Contains(upsert, required) {
			t.Fatalf("upsert item is missing quiz threshold guard %q", required)
		}
	}
	update := strings.ToLower(updateItem)
	for _, required := range []string{
		"pass_pct = case",
		"kind) = 'quiz' then 100",
	} {
		if !strings.Contains(update, required) {
			t.Fatalf("update item is missing quiz threshold guard %q", required)
		}
	}
}
