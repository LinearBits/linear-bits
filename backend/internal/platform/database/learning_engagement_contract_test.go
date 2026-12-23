package database

import (
	"os"
	"strings"
	"testing"

	embeddeddb "github.com/LinearBits/linear-bits/db"
)

// The arcade badge wall reads public.achievements alongside learning badges.
// Both the query source and the generated Go must filter on scope = 'arcade'.
func TestArcadeAchievementListStaysScopedAfterTheLearnCatalogLands(t *testing.T) {
	for _, path := range []string{
		"../../../db/queries/learning/achievements.sql",
		"../../domains/learning/learning/sqlcgen/achievements.sql.go",
	} {
		body, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		listing := string(body)
		if i := strings.Index(listing, "ListAchievements"); i >= 0 {
			listing = listing[i:]
		}
		if !strings.Contains(listing, "where scope = 'arcade'") {
			t.Errorf("%s: the arcade achievement listing is not scope-filtered", path)
		}
	}
}

func TestLearningEngagementSchemaContracts(t *testing.T) {
	idBody, err := embeddeddb.Migrations.ReadFile("migrations/003_identity_and_access.sql")
	if err != nil {
		t.Fatal(err)
	}
	idSQL := strings.ToLower(string(idBody))
	for _, contract := range []string{
		"create table public.client_error_reports",
		"client_error_reports_received_idx",
		"client_error_reports_fingerprint_idx",
		"length(message) <= 300",
		"length(stack) <= 4000",
		"octet_length((tags)::text) <= 2048",
		"octet_length((extra)::text) <= 8192",
	} {
		if !strings.Contains(idSQL, contract) {
			t.Errorf("003_identity_and_access.sql missing contract %q", contract)
		}
	}

	learnBody, err := embeddeddb.Migrations.ReadFile("migrations/004_learning_and_content.sql")
	if err != nil {
		t.Fatal(err)
	}
	learnSQL := strings.ToLower(string(learnBody))
	for _, contract := range []string{
		"create table public.problem_submissions",
		"octet_length(code) <= 65536",
		"problem_submissions_cases_check",
		"problem_submissions_owner_problem_idx",
		"create table public.learning_daily_challenges",
		"create table public.learning_daily_completions",
		"learning_daily_completions_profile_idx",
		"achievements_scope_check",
		"create table public.learning_xp_events",
		"primary key (profile_id, earned_on, source)",
	} {
		if !strings.Contains(learnSQL, contract) {
			t.Errorf("004_learning_and_content.sql missing contract %q", contract)
		}
	}
}
