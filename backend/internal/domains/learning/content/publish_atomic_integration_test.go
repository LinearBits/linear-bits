//go:build integration

package content

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Publish validation runs inside the publish transaction and share-locks the
// prerequisites it checks. An unpublish of a prerequisite that is in flight
// when the dependent is published must be seen: before, validation read the
// prerequisite outside the transaction, passed, and the dependent went live
// requiring an item learners could no longer open.
func TestPublishWaitsForAnInFlightPrerequisiteUnpublish(t *testing.T) {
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

	const course = "publish-atomic-course-test"
	const topic = "publish-atomic-topic-test"
	const prerequisite = "publish-atomic-prereq-test"
	const dependent = "publish-atomic-dependent-test"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, course)
	})
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, $1)`, course); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, $1)`, topic, course); err != nil {
		t.Fatal(err)
	}
	for _, in := range []struct {
		id      string
		prereqs []string
	}{{prerequisite, []string{}}, {dependent, []string{prerequisite}}} {
		if _, err := pool.Exec(ctx, `
insert into public.items (
  id, course_id, topic_id, kind, title, curriculum_role, required_for_completion, prereqs, lesson_body
) values ($1, $2, $3, 'reading', $1, 'reference', false, $4,
          '{"kind":"lesson","blocks":[]}'::jsonb)`, in.id, course, topic, in.prereqs); err != nil {
			t.Fatal(err)
		}
	}
	repo := TestRepository(database.NewDB(pool))
	if _, err := repo.UpdateItemPublished(ctx, prerequisite, true); err != nil {
		t.Fatalf("publish prerequisite: %v", err)
	}

	// An editor's unpublish of the prerequisite, holding its row lock.
	unpublish, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer unpublish.Rollback(context.Background()) //nolint:errcheck
	if _, err := unpublish.Exec(ctx, `update public.items set published_at = null where id = $1`, prerequisite); err != nil {
		t.Fatal(err)
	}

	done := make(chan error, 1)
	go func() {
		_, err := repo.UpdateItemPublished(ctx, dependent, true)
		done <- err
	}()
	select {
	case err := <-done:
		t.Fatalf("publish finished while the prerequisite unpublish was in flight: %v", err)
	case <-time.After(300 * time.Millisecond):
	}
	if err := unpublish.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	var validation *PublishValidationError
	if err := <-done; !errors.As(err, &validation) {
		t.Fatalf("publish err = %v, want a validation error for the unpublished prerequisite", err)
	}
	if item, err := repo.adminItemByID(ctx, dependent); err != nil || item == nil || item.Published {
		t.Fatalf("dependent published=%v err=%v", item != nil && item.Published, err)
	}
}

// Two items that name each other as prerequisites, published at the same time,
// must not deadlock. Each publish used to lock its own row first and then
// share-lock the other's, so the pair waited on each other until Postgres
// killed one with 40P01. A blocker holding the shared problem row parks both
// publishes mid-flight so the interleaving is deterministic.
func TestMutualPrerequisitePublishesDoNotDeadlock(t *testing.T) {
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

	const course = "publish-mutual-course-test"
	const topic = "publish-mutual-topic-test"
	const problem = "publish-mutual-problem-test"
	const first = "publish-mutual-a-test"
	const second = "publish-mutual-b-test"
	cleanup := func() {
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, course)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id = $1`, problem)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, $1)`, course); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, $1)`, topic, course); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.problems (id, title) values ($1, $1)`, problem); err != nil {
		t.Fatal(err)
	}
	for _, in := range [][2]string{{first, second}, {second, first}} {
		if _, err := pool.Exec(ctx, `
insert into public.items (
  id, course_id, topic_id, kind, title, curriculum_role, required_for_completion, prereqs, problem_id
) values ($1, $2, $3, 'problem', $1, 'reference', false, $4, $5)`,
			in[0], course, topic, []string{in[1]}, problem); err != nil {
			t.Fatal(err)
		}
	}
	repo := TestRepository(database.NewDB(pool))

	blocker, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer blocker.Rollback(context.Background()) //nolint:errcheck
	if _, err := blocker.Exec(ctx, `select id from public.problems where id = $1 for update`, problem); err != nil {
		t.Fatal(err)
	}

	results := make(chan error, 2)
	for _, id := range []string{first, second} {
		go func() {
			_, err := repo.UpdateItemPublished(ctx, id, true)
			results <- err
		}()
	}
	// Wait until both publishes are parked on a lock before releasing the blocker.
	deadline := time.Now().Add(5 * time.Second)
	for {
		var waiting int
		if err := pool.QueryRow(ctx, `
select count(*) from pg_stat_activity
where datname = current_database() and wait_event_type = 'Lock' and query like '%public.%'`,
		).Scan(&waiting); err != nil {
			t.Fatal(err)
		}
		if waiting >= 2 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("only %d publishes reached a lock wait", waiting)
		}
		time.Sleep(10 * time.Millisecond)
	}
	if err := blocker.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		err := <-results
		var validation *PublishValidationError
		if err != nil && !errors.As(err, &validation) {
			t.Fatalf("publish err = %v, want success or a validation error (no deadlock)", err)
		}
	}
}
