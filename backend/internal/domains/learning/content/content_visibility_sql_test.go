package content

import (
	"os"
	"strings"
	"testing"
)

func TestPublicProblemRequiresActiveParentCourseAndTopic(t *testing.T) {
	raw, err := os.ReadFile("../../../../db/queries/content/content.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(raw)
	start := strings.Index(sql, "-- name: ContentProblemByID :one")
	if start < 0 {
		t.Fatal("ContentProblemByID query not found")
	}
	end := strings.Index(sql[start:], "-- name: ContentProblemTags :many")
	if end < 0 {
		t.Fatal("ContentProblemByID query not found")
	}
	query := sql[start : start+end]
	for _, required := range []string{
		"join public.courses c",
		"c.archived_at is null",
		"left join public.topics t",
		"t.archived_at is null",
		"(i.topic_id is null or t.id is not null)",
	} {
		if !strings.Contains(query, required) {
			t.Errorf("ContentProblemByID missing public-parent guard %q", required)
		}
	}
}

func TestProblemStatementQuerySkipsHeavyColumns(t *testing.T) {
	raw, err := os.ReadFile("../../../../db/queries/content/content.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(raw)
	start := strings.Index(sql, "-- name: ContentProblemStatementByID :one")
	if start < 0 {
		t.Fatal("ContentProblemStatementByID query not found")
	}
	end := strings.Index(sql[start:], "-- name: ContentProblemSolutions :many")
	if end < 0 {
		t.Fatal("ContentProblemStatementByID query terminator not found")
	}
	query := sql[start : start+end]
	for _, banned := range []string{"p.svg", "p.extra"} {
		if strings.Contains(query, banned) {
			t.Errorf("statement query still reads %s", banned)
		}
	}
	for _, required := range []string{
		"coalesce(p.narrative, '') as narrative",
		"coalesce(p.gist, '') as gist",
		"join public.courses c",
		"c.archived_at is null",
		"(i.topic_id is null or t.id is not null)",
	} {
		if !strings.Contains(query, required) {
			t.Errorf("statement query missing %q", required)
		}
	}
}

func TestPublicProblemPlacementLookupRequiresLiveProblem(t *testing.T) {
	raw, err := os.ReadFile("repository.go")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(raw)
	start := strings.Index(sql, "func (r *Repository) PublicItemIDsByProblemIDs")
	if start < 0 {
		t.Fatal("PublicItemIDsByProblemIDs not found")
	}
	end := strings.Index(sql[start:], "// problemAnimations returns")
	if end < 0 {
		t.Fatal("PublicItemIDsByProblemIDs terminator not found")
	}
	query := sql[start : start+end]
	for _, required := range []string{
		"join public.problems p",
		"p.id = i.problem_id",
		"p.archived_at is null",
	} {
		if !strings.Contains(query, required) {
			t.Errorf("public problem placement lookup missing %q", required)
		}
	}
}

func TestQuizChoiceUpsertCannotReparentExistingChoice(t *testing.T) {
	raw, err := os.ReadFile("../../../../db/queries/content/content.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := string(raw)
	start := strings.Index(sql, "-- name: UpsertQuizChoice :one")
	if start < 0 {
		t.Fatal("UpsertQuizChoice query not found")
	}
	end := strings.Index(sql[start:], "-- name: DeleteQuizChoice :execrows")
	if end < 0 {
		t.Fatal("UpsertQuizChoice query terminator not found")
	}
	query := sql[start : start+end]
	if !strings.Contains(query, "where quiz_choices.question_id = excluded.question_id") {
		t.Fatal("UpsertQuizChoice can reparent an id owned by another question")
	}
}

func TestListPatternQuestsGuardsDrawCountCastAndParentVisibility(t *testing.T) {
	raw, err := os.ReadFile("repository_pattern_quests.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(raw)
	if strings.Contains(src, "coalesce((lesson_body->>'drawCount')::int") {
		t.Fatal("ListPatternQuests still uses unguarded (lesson_body->>'drawCount')::int cast")
	}
	for _, required := range []string{
		"join public.courses c",
		"c.archived_at is null",
		"left join public.topics t",
		"t.archived_at is null",
		"(i.topic_id is null or t.id is not null)",
		"^[0-9]{1,6}$",
		"drawCount > questionCount",
	} {
		if !strings.Contains(src, required) {
			t.Errorf("ListPatternQuests missing %q", required)
		}
	}
}

// The list must name the version the checkpoint and the grader use
// (authoredCheckpointVersion: the item's own, then the body's). items.content_version
// is never blank, so reading the body's first listed a version no checkpoint
// is served or graded under whenever the two differ.
func TestListPatternQuestsPrefersTheItemContentVersion(t *testing.T) {
	raw, err := os.ReadFile("repository_pattern_quests.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(raw)
	item := strings.Index(src, "i.content_version")
	body := strings.Index(src, "lesson_body->>'contentVersion'")
	if item < 0 || body < 0 || item > body {
		t.Fatal("ListPatternQuests reads the body's contentVersion before the item's own")
	}
}
