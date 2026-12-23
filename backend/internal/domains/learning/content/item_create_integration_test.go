//go:build integration

package content

import (
	"context"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestCreateItemWithProblemAtomicPostgres(t *testing.T) {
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

	courseID := "atomic-item-course-test"
	topicID := "atomic-item-topic-test"
	itemID := "atomic-item-test"
	failedID := "atomic-item-failed-test"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id=$1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id=$1 or id=$2`, itemID, failedID)
		// A created problem opens as Pro, so it leaves a paywall row behind.
		_, _ = pool.Exec(context.Background(), `delete from billing.paywalls where ref_type='problem' and (ref_id=$1 or ref_id=$2)`, itemID, failedID)
	})
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Atomic item test')`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, 'Topic')`, topicID, courseID); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	kind, title, role, difficulty := "problem", "New problem", "core", "Medium"
	required := true
	badTopic := "missing-atomic-topic-test"
	if _, err := repo.CreateItemWithProblem(ctx, ItemInput{
		ID: failedID, CourseID: courseID, TopicID: &badTopic, ProblemID: &failedID,
		Kind: &kind, Title: &title, Difficulty: &difficulty, CurriculumRole: &role,
		RequiredForCompletion: &required,
	}); err == nil {
		t.Fatal("expected item FK failure")
	}
	var failedProblemCount int
	if err := pool.QueryRow(ctx, `select count(*) from public.problems where id=$1`, failedID).Scan(&failedProblemCount); err != nil || failedProblemCount != 0 {
		t.Fatalf("failed problem rows=%d err=%v", failedProblemCount, err)
	}

	item, err := repo.CreateItemWithProblem(ctx, ItemInput{
		ID: itemID, CourseID: courseID, TopicID: &topicID, ProblemID: &itemID,
		Kind: &kind, Title: &title, Difficulty: &difficulty, CurriculumRole: &role,
		RequiredForCompletion: &required,
	})
	if err != nil || item == nil || item.ID != itemID || item.ProblemID == nil || *item.ProblemID != itemID || !item.RequiredForCompletion {
		t.Fatalf("created item=%+v err=%v", item, err)
	}
	var pluginID string
	if err := pool.QueryRow(ctx, `select plugin_id from public.problems where id=$1`, itemID).Scan(&pluginID); err != nil || pluginID != itemID {
		t.Fatalf("problem plugin=%q err=%v", pluginID, err)
	}
	adminCatalog, err := repo.AdminContentCatalog(ctx)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, course := range adminCatalog {
		if course.ID != courseID {
			continue
		}
		for _, topic := range course.Topics {
			for _, candidate := range topic.Items {
				found = found || candidate.ID == itemID
			}
		}
	}
	if !found {
		t.Fatal("new item missing from admin catalog")
	}
	publicItem, err := repo.PublicContentItemByID(ctx, itemID)
	if err != nil || publicItem != nil {
		t.Fatalf("unpublished public item=%+v err=%v", publicItem, err)
	}
}
