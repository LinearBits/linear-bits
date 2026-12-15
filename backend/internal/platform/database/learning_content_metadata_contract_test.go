package database

import (
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

func TestContentSeedOnlyReconcilesMissingLearningMetadata(t *testing.T) {
	sql := strings.ToLower(string(embeddeddb.ContentSeedSQL))
	start := strings.Index(sql, "on conflict (id) do update set")
	if start == -1 {
		t.Fatal("content seed is missing item metadata reconciliation")
	}
	reconciliation := sql[start:]
	for _, required := range []string{
		"curriculum_role = case",
		"required_for_completion = case",
		"skill_ids = case",
		"learning_objectives = case",
		"content_version = case",
		"pass_pct = case",
		"r.action not in ('created', 'source-sync')",
	} {
		if !strings.Contains(reconciliation, required) {
			t.Fatalf("content seed reconciliation is missing %q", required)
		}
	}
	for _, authored := range []string{"published_at", "lesson_body", "title", "summary"} {
		if strings.Contains(reconciliation, authored+" = excluded.") {
			t.Fatalf("content seed reconciliation unconditionally overwrites authored field %q", authored)
		}
	}
	for _, authored := range []string{"lesson_body", "title", "summary"} {
		start := strings.Index(reconciliation, authored+" = case")
		if start == -1 {
			continue
		}
		clause := reconciliation[start:]
		if end := strings.Index(clause, "\n  end,"); end != -1 {
			clause = clause[:end]
		}
		if !strings.Contains(clause, "r.action not in ('created', 'source-sync')") {
			t.Fatalf("authored field %q is refreshed without the admin-revision guard", authored)
		}
	}
}

func TestContentSeedUsesHundredPercentForEveryQuiz(t *testing.T) {
	quizRows := 0
	for lineNumber, line := range strings.Split(string(embeddeddb.ContentSeedSQL), "\n") {
		if !strings.Contains(line, ", 'quiz',") {
			continue
		}
		quizRows++
		if !strings.Contains(line, ", 100, '{\"kind\"") {
			t.Fatalf("quiz row %d does not persist pass_pct=100", lineNumber+1)
		}
		rest := line
		for {
			start := strings.Index(rest, `"passPct":`)
			if start == -1 {
				break
			}
			value := rest[start+len(`"passPct":`):]
			end := 0
			for end < len(value) && value[end] >= '0' && value[end] <= '9' {
				end++
			}
			if end == 0 || value[:end] != "100" {
				t.Fatalf("quiz row %d contains non-100 JSON passPct", lineNumber+1)
			}
			rest = value[end:]
		}
	}
	if quizRows == 0 {
		t.Fatal("content seed has no quiz rows")
	}
}

func TestLearningContentAndAISafetySchemaContracts(t *testing.T) {
	body, err := embeddeddb.Migrations.ReadFile("migrations/004_learning_and_content.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.ToLower(string(body))
	for _, required := range []string{
		"items_quiz_pass_pct_100_check",
		"create table public.typealong_progress",
		"create table public.learning_ai_daily_usage",
		"primary key (profile_id, usage_day)",
		"create table public.learning_ai_hint_progress",
		"highest_hint_level smallint",
		"create table public.learning_ai_audit",
		"unique (profile_id, request_id)",
		"quota_consumed boolean",
		"create table public.learning_assignments",
		"create table public.learning_coaching_notes",
		"create table public.learning_coaching_shares",
		"create table public.memory_scene_overrides",
		"create table public.memory_scene_retirements",
		"learning_item_embedding_invalidation",
		"learning_skill_evidence_projection",
	} {
		if !strings.Contains(sql, required) {
			t.Errorf("004_learning_and_content.sql missing contract %q", required)
		}
	}
}
