//go:build integration

package content

import (
	"context"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Every create path defaults Easy problems to Free and non-Easy problems to Pro
// (`premium_content` with read preview) while honoring explicit Free/Pro overrides.
func TestNewProblemPaywallRowsPostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	courseID, topicID := "new-access-course-test", "new-access-topic-test"
	ids := []string{
		"new-access-item-pro",
		"new-access-item-default-medium",
		"new-access-item-easy-default",
		"new-access-item-medium-free",
		"new-access-problem-pro",
		"new-access-problem-easy",
		"new-access-import-pro",
		"new-access-import-default-medium",
		"new-access-import-easy",
		"new-access-import-free",
	}
	cleanup := func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from billing.paywalls where ref_type = 'problem' and ref_id = any($1)`, ids)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = any($1)`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'New access test')`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, 'Topic')`, topicID, courseID); err != nil {
		t.Fatal(err)
	}

	repo := NewRepository(database.NewDB(pool))
	kind, title, role := "problem", "New problem", "core"
	medium, easy := "Medium", "Easy"
	required := true
	for _, tc := range []struct {
		id, difficulty, access string
	}{
		{"new-access-item-pro", medium, newProblemAccessPro},
		{"new-access-item-default-medium", medium, ""},
		{"new-access-item-easy-default", easy, ""},
		{"new-access-item-medium-free", medium, newProblemAccessFree},
	} {
		id, diff := tc.id, tc.difficulty
		if _, err := repo.CreateItemWithProblem(ctx, ItemInput{
			ID: id, CourseID: courseID, TopicID: &topicID, ProblemID: &id,
			Kind: &kind, Title: &title, Difficulty: &diff, CurriculumRole: &role,
			RequiredForCompletion: &required, Access: tc.access,
		}); err != nil {
			t.Fatalf("create %s: %v", id, err)
		}
	}
	if _, err := repo.UpsertProblem(ctx, ProblemInput{ID: "new-access-problem-pro", Title: "Problem", Difficulty: &medium, Access: newProblemAccessPro}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertProblem(ctx, ProblemInput{ID: "new-access-problem-easy", Title: "Problem Easy", Difficulty: &easy}); err != nil {
		t.Fatal(err)
	}
	rows, err := normalizeContentImport([]contentImportRow{
		{Type: "problem", ID: "new-access-import-pro", Title: "Imported", CourseID: courseID, TopicID: topicID, Difficulty: "Easy", Access: "pro"},
		{Type: "problem", ID: "new-access-import-default-medium", Title: "Imported default medium", CourseID: courseID, TopicID: topicID, Difficulty: "Medium"},
		{Type: "problem", ID: "new-access-import-easy", Title: "Imported easy", CourseID: courseID, TopicID: topicID, Difficulty: "Easy"},
		{Type: "problem", ID: "new-access-import-free", Title: "Imported free override", CourseID: courseID, TopicID: topicID, Difficulty: "Medium", Access: "free"},
	})
	if err != nil {
		t.Fatal(err)
	}
	// No actor: the audit row records a system import, so no profile is needed.
	if err := repo.ImportContent(ctx, nil, httptest.NewRequest("POST", "/api/content/admin/import", nil), rows); err != nil {
		t.Fatal(err)
	}

	walled := map[string]bool{}
	result, err := pool.Query(ctx, `
select ref_id from billing.paywalls
where ref_type = 'problem' and ref_id = any($1)
  and required_entitlement = 'premium_content' and preview
  and coalesce(btrim(required_offer_id), '') = ''`, ids)
	if err != nil {
		t.Fatal(err)
	}
	for result.Next() {
		var id string
		if err := result.Scan(&id); err != nil {
			t.Fatal(err)
		}
		walled[id] = true
	}
	result.Close()
	for _, id := range ids {
		wantPro := id == "new-access-item-pro" ||
			id == "new-access-item-default-medium" ||
			id == "new-access-problem-pro" ||
			id == "new-access-import-pro" ||
			id == "new-access-import-default-medium"
		if walled[id] != wantPro {
			t.Errorf("%s: plan paywall = %v, want %v", id, walled[id], wantPro)
		}
	}
}

func TestDifficultyChangeSyncsPaywallAndPreservesManualOverridePostgres(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const (
		courseID  = "diff-sync-course-test"
		topicID   = "diff-sync-topic-test"
		problemID = "diff-sync-problem-test"
	)
	topicRef, problemRef := topicID, problemID
	cleanup := func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from billing.paywalls where ref_type = 'problem' and ref_id = $1`, problemID)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = $1`, problemID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Diff sync test')`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, 'Topic')`, topicID, courseID); err != nil {
		t.Fatal(err)
	}

	hasPlanPaywall := func(t *testing.T) (exists, preview bool) {
		t.Helper()
		err := pool.QueryRow(ctx, `
select preview from billing.paywalls
where ref_type = 'problem' and ref_id = $1
  and required_entitlement = 'premium_content'
  and coalesce(btrim(required_offer_id), '') = ''`, problemID).Scan(&preview)
		if err != nil {
			return false, false
		}
		return true, preview
	}

	repo := NewRepository(database.NewDB(pool))
	kind, title, role, medium := "problem", "Sync problem", "core", "Medium"
	easy, hard := "Easy", "Hard"
	required := true
	if _, err := repo.CreateItemWithProblem(ctx, ItemInput{
		ID: problemID, CourseID: courseID, TopicID: &topicRef, ProblemID: &problemRef,
		Kind: &kind, Title: &title, Difficulty: &medium, CurriculumRole: &role,
		RequiredForCompletion: &required,
	}); err != nil {
		t.Fatalf("create: %v", err)
	}
	if ok, prev := hasPlanPaywall(t); !ok || !prev {
		t.Fatalf("initial Medium problem paywall = (%v, %v), want (true, true)", ok, prev)
	}

	// Simulate an admin removing the paywall manually, then updating an unrelated
	// field without changing difficulty -> manual override must be preserved.
	if _, err := pool.Exec(ctx, `delete from billing.paywalls where ref_type = 'problem' and ref_id = $1`, problemID); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpdateProblem(ctx, problemID, ProblemInput{
		ID: problemID, Title: "Sync problem edited", Difficulty: &medium,
	}); err != nil {
		t.Fatalf("UpdateProblem same difficulty: %v", err)
	}
	if ok, _ := hasPlanPaywall(t); ok {
		t.Fatal("UpdateProblem with unchanged difficulty clobbered manual Free override")
	}

	// Re-rating Medium -> Hard must add the default premium_content paywall.
	if _, err := repo.UpdateProblem(ctx, problemID, ProblemInput{
		ID: problemID, Title: "Sync problem hard", Difficulty: &hard,
	}); err != nil {
		t.Fatalf("UpdateProblem Medium->Hard: %v", err)
	}
	if ok, prev := hasPlanPaywall(t); !ok || !prev {
		t.Fatalf("Medium->Hard paywall = (%v, %v), want (true, true)", ok, prev)
	}

	// Re-rating Hard -> Easy via UpdateProblem must clear the paywall.
	if _, err := repo.UpdateProblem(ctx, problemID, ProblemInput{
		ID: problemID, Title: "Sync problem easy", Difficulty: &easy,
	}); err != nil {
		t.Fatalf("UpdateProblem Hard->Easy: %v", err)
	}
	if ok, _ := hasPlanPaywall(t); ok {
		t.Fatal("Hard->Easy via UpdateProblem left plan paywall behind")
	}

	// Simulate manual Pro override on Easy problem + unchanged UpdateItem -> preserved.
	if _, err := pool.Exec(ctx, `
insert into billing.paywalls (ref_type, ref_id, required_entitlement, preview, required_offer_id)
values ('problem', $1, 'premium_content', true, NULL)`, problemID); err != nil {
		t.Fatal(err)
	}
	itemTitle := "Sync item edited"
	if _, err := repo.UpdateItem(ctx, problemID, ItemInput{
		ID: problemID, CourseID: courseID, TopicID: &topicRef, ProblemID: &problemRef,
		Kind: &kind, Title: &itemTitle, Difficulty: &easy,
	}); err != nil {
		t.Fatalf("UpdateItem unchanged difficulty: %v", err)
	}
	if ok, _ := hasPlanPaywall(t); !ok {
		t.Fatal("UpdateItem with unchanged difficulty clobbered manual Pro override")
	}

	// Re-rating Easy -> Medium via UpdateItem vs Medium -> Easy via UpdateItem.
	if _, err := repo.UpdateItem(ctx, problemID, ItemInput{
		ID: problemID, CourseID: courseID, TopicID: &topicRef, ProblemID: &problemRef,
		Kind: &kind, Title: &itemTitle, Difficulty: &medium,
	}); err != nil {
		t.Fatalf("UpdateItem Easy->Medium: %v", err)
	}
	if ok, prev := hasPlanPaywall(t); !ok || !prev {
		t.Fatalf("UpdateItem Easy->Medium paywall = (%v, %v), want (true, true)", ok, prev)
	}
	if _, err := repo.UpdateItem(ctx, problemID, ItemInput{
		ID: problemID, CourseID: courseID, TopicID: &topicRef, ProblemID: &problemRef,
		Kind: &kind, Title: &itemTitle, Difficulty: &easy,
	}); err != nil {
		t.Fatalf("UpdateItem Medium->Easy: %v", err)
	}
	if ok, _ := hasPlanPaywall(t); ok {
		t.Fatal("UpdateItem Medium->Easy left plan paywall behind")
	}
}
