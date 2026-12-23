//go:build integration

package content

import (
	"context"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPublishingPrerequisitesFollowPublicVisibility(t *testing.T) {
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

	const prerequisiteCourse = "publish-prereq-course-test"
	const dependentCourse = "publish-dependent-course-test"
	const prerequisiteTopic = "publish-prereq-topic-test"
	const dependentTopic = "publish-dependent-topic-test"
	const prerequisiteItem = "publish-prereq-item-test"
	const dependentItem = "publish-dependent-item-test"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id in ($1, $2)`, prerequisiteCourse, dependentCourse)
	})
	for _, id := range []string{prerequisiteCourse, dependentCourse} {
		if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, $1)`, id); err != nil {
			t.Fatal(err)
		}
	}
	for _, pair := range [][2]string{{prerequisiteTopic, prerequisiteCourse}, {dependentTopic, dependentCourse}} {
		if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, $1)`, pair[0], pair[1]); err != nil {
			t.Fatal(err)
		}
	}
	for _, input := range []struct {
		id, courseID, topicID string
		prereqs               []string
	}{
		{prerequisiteItem, prerequisiteCourse, prerequisiteTopic, []string{}},
		{dependentItem, dependentCourse, dependentTopic, []string{prerequisiteItem}},
	} {
		if _, err := pool.Exec(ctx, `
insert into public.items (
  id, course_id, topic_id, kind, title, curriculum_role, required_for_completion, prereqs, lesson_body
) values ($1, $2, $3, 'reading', $1, 'reference', false, $4,
          '{"kind":"lesson","blocks":[]}'::jsonb)`,
			input.id, input.courseID, input.topicID, input.prereqs,
		); err != nil {
			t.Fatal(err)
		}
	}

	repo := TestRepository(database.NewDB(pool))
	if _, err := repo.UpdateItemPublished(ctx, prerequisiteItem, true); err != nil {
		t.Fatalf("publish prerequisite: %v", err)
	}
	if _, err := repo.UpdateItemPublished(ctx, dependentItem, true); err != nil {
		t.Fatalf("publish cross-course dependent: %v", err)
	}
	if _, err := repo.UpdateItemPublished(ctx, dependentItem, false); err != nil {
		t.Fatalf("unpublish dependent: %v", err)
	}
	if ok, err := repo.ArchiveCourse(ctx, prerequisiteCourse); err != nil || !ok {
		t.Fatalf("archive prerequisite course: ok=%v err=%v", ok, err)
	}
	if item, err := repo.PublicContentItemByID(ctx, prerequisiteItem); err != nil || item != nil {
		t.Fatalf("archived prerequisite visible: item=%+v err=%v", item, err)
	}
	if _, err := repo.UpdateItemPublished(ctx, dependentItem, true); err == nil {
		t.Fatal("published dependent with unavailable prerequisite")
	}
}
