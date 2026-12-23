//go:build integration

package content

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestBrowseTaxonomyLearningModesPostgres(t *testing.T) {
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
	repo := TestRepository(database.NewDB(pool))
	for _, id := range []string{"go-values-types", "pointer-memory-class"} {
		seeded, err := repo.getBrowseCategory(ctx, id)
		if err != nil || seeded == nil || seeded.ItemMode != "curriculum" || seeded.CurriculumContract != "lesson-only" {
			t.Fatalf("seeded lesson category %s=%+v err=%v", id, seeded, err)
		}
	}

	const categoryID = "taxonomy-learning-modes-test"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.browse_categories where id=$1`, categoryID)
	})
	mode, contract := "curriculum", "lesson-only"
	created, err := repo.UpsertBrowseCategory(ctx, BrowseCategoryInput{
		ID: categoryID, Title: "Test lessons", ItemMode: &mode, CurriculumContract: &contract,
		Sources: []BrowseCategorySource{{CourseID: "golang-tiny"}},
	})
	if err != nil || created == nil || created.ItemMode != mode || created.CurriculumContract != contract {
		t.Fatalf("created category=%+v err=%v", created, err)
	}

	mode, contract = "problems", "teach-practice-assess"
	updated, err := repo.UpdateBrowseCategory(ctx, categoryID, BrowseCategoryInput{
		ItemMode: &mode, CurriculumContract: &contract,
	})
	if err != nil || updated == nil || updated.ItemMode != mode || updated.CurriculumContract != contract {
		t.Fatalf("updated category=%+v err=%v", updated, err)
	}

	h := NewHandler(repo, stubAuth{})
	rec := httptest.NewRecorder()
	h.handleContentBrowse(rec, httptest.NewRequest(http.MethodGet, "/api/content/browse", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("public browse status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body BrowseTaxonomy
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, category := range body.Categories {
		if category.ID == categoryID {
			found = category.ItemMode == mode && category.CurriculumContract == contract
		}
	}
	if !found {
		t.Fatal("public browse did not return updated category learning modes")
	}
	algorithmsChapters := []string{
		"streams-io", "patterns-scanning", "patterns-search-order", "patterns-links-bits",
		"patterns-graph-traversal", "patterns-graph-connectivity", "patterns-choices",
		"pointer-memory-class",
	}
	algorithmsFound := false
	for _, track := range body.Tracks {
		if track.ID == "algorithm-patterns" {
			t.Fatal("public browse still lists Algorithm Patterns as a separate course")
		}
		if track.ID == "algorithms" {
			previous := -1
			for _, chapter := range algorithmsChapters {
				position := slices.Index(track.CategoryIDs, chapter)
				if position <= previous {
					t.Fatalf("public Algorithms track shows missing or reordered chapter %s: %v", chapter, track.CategoryIDs)
				}
				previous = position
			}
			algorithmsFound = true
		}
	}
	if !algorithmsFound {
		t.Fatal("public browse omitted the merged Algorithms course")
	}
}

func TestAlgorithmsBrowseMergePreservesExistingCourseState(t *testing.T) {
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
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tx.Rollback(ctx) })

	if _, err := tx.Exec(ctx, `
		update public.browse_tracks set title = 'Operator Algorithms' where id = 'algorithms';
		update public.browse_categories set archived_at = now() where id = 'patterns-choices';
	`); err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := tx.QueryRow(ctx, `insert into public.profiles (id, display_name, avatar_seed, is_test)
		values (gen_random_uuid(), 'Algorithms browse merge', 'algorithms', true) returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, `insert into public.course_enrollments (profile_id, course_id, last_item_id, progress)
		values ($1, 'algorithm-patterns', 'pattern-two-pointers', 0.5)`, profileID); err != nil {
		t.Fatal(err)
	}

	var appended []string
	if err := tx.QueryRow(ctx, `select array_agg(category_id order by sort_order, category_id)
		from public.browse_track_categories where track_id = 'algorithms' and category_id in (
			select category_id from public.browse_track_categories where track_id = 'algorithm-patterns'
		)`).Scan(&appended); err != nil {
		t.Fatal(err)
	}
	wantAppended := []string{
		"patterns-scanning", "patterns-search-order", "patterns-links-bits",
		"patterns-graph-traversal", "patterns-graph-connectivity", "patterns-choices", "pointer-memory-class",
	}
	if !slices.Equal(appended, wantAppended) {
		t.Fatalf("merged category order = %v, want %v", appended, wantAppended)
	}
	var operatorTitle, legacyArchived, chapterArchived, learnerProgress bool
	if err := tx.QueryRow(ctx, `select
		exists (select 1 from public.browse_tracks
			where id = 'algorithms' and title = 'Operator Algorithms' and archived_at is null),
		exists (select 1 from public.browse_tracks
			where id = 'algorithm-patterns' and archived_at is not null),
		exists (select 1 from public.browse_categories
			where id = 'patterns-choices' and archived_at is not null),
		exists (select 1 from public.course_enrollments
			where profile_id = $1 and course_id = 'algorithm-patterns'
			  and last_item_id = 'pattern-two-pointers' and progress = 0.5)
	`, profileID).Scan(&operatorTitle, &legacyArchived, &chapterArchived, &learnerProgress); err != nil {
		t.Fatal(err)
	}
	if !operatorTitle || !legacyArchived || !chapterArchived || !learnerProgress {
		t.Errorf("merge state: operator title=%v legacy archived=%v chapter archived=%v learner progress=%v",
			operatorTitle, legacyArchived, chapterArchived, learnerProgress)
	}
}
