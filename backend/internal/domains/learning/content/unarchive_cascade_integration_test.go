//go:build integration

package content

import (
	"context"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Restoring an item or a problem brings back what its own archive took down
// with it, and nothing that was archived separately.
func TestUnarchiveRestoresWhatTheArchiveCascaded(t *testing.T) {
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
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	course := "unarchive-course-" + suffix
	problem := "unarchive-problem-" + suffix
	item := "unarchive-item-" + suffix
	cascadedQuestion := problem + "::q1"
	ownQuestion := problem + "::q2"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = $1`, course)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, course)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id = $1`, problem)
	})
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Course')`, course); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.problems (id, title, difficulty) values ($1, 'Problem', 'Easy')`, problem); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.quiz_questions (id, problem_id, prompt) values ($1, $3, 'q1'), ($2, $3, 'q2')`,
		cascadedQuestion, ownQuestion, problem); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, problem_id, kind, title, published_at)
values ($1, $2, $3, 'problem', 'Item', now())`, item, course, problem); err != nil {
		t.Fatal(err)
	}
	// Archived on its own before the item archive, so neither restore may touch it.
	if _, err := pool.Exec(ctx,
		`update public.quiz_questions set archived_at = now() - interval '1 day' where id = $1`, ownQuestion); err != nil {
		t.Fatal(err)
	}
	repo := NewRepository(database.NewDB(pool))
	t.Cleanup(invalidateCatalogCache)
	archived := func(table, id string) bool {
		t.Helper()
		var at *time.Time
		if err := pool.QueryRow(ctx, `select archived_at from public.`+table+` where id = $1`, id).Scan(&at); err != nil {
			t.Fatal(err)
		}
		return at != nil
	}

	if ok, err := repo.ArchiveItem(ctx, item); err != nil || !ok {
		t.Fatalf("archive item ok=%v err=%v", ok, err)
	}
	if !archived("problems", problem) || !archived("quiz_questions", cascadedQuestion) {
		t.Fatal("archiving the problem's only item must archive the problem and its questions")
	}
	if ok, err := repo.UnarchiveItem(ctx, item); err != nil || !ok {
		t.Fatalf("unarchive item ok=%v err=%v", ok, err)
	}
	if archived("items", item) || archived("problems", problem) || archived("quiz_questions", cascadedQuestion) {
		t.Fatal("restoring the item must restore the problem and questions its archive took down")
	}
	if !archived("quiz_questions", ownQuestion) {
		t.Fatal("a question archived on its own must stay archived")
	}
	if ok, err := repo.UnarchiveItem(ctx, item); err != nil || ok {
		t.Fatalf("unarchiving a live item ok=%v err=%v, want false", ok, err)
	}

	if ok, err := repo.ArchiveProblem(ctx, problem); err != nil || !ok {
		t.Fatalf("archive problem ok=%v err=%v", ok, err)
	}
	if ok, err := repo.UnarchiveProblem(ctx, problem); err != nil || !ok {
		t.Fatalf("unarchive problem ok=%v err=%v", ok, err)
	}
	if archived("problems", problem) || archived("quiz_questions", cascadedQuestion) {
		t.Fatal("restoring the problem must restore the questions its archive took down")
	}
	if !archived("quiz_questions", ownQuestion) {
		t.Fatal("a question archived on its own must stay archived")
	}
	if ok, err := repo.UnarchiveProblem(ctx, problem); err != nil || ok {
		t.Fatalf("unarchiving a live problem ok=%v err=%v, want false", ok, err)
	}

	// An editor's own archive of the problem is not undone by restoring an item.
	if ok, err := repo.ArchiveProblem(ctx, problem); err != nil || !ok {
		t.Fatalf("archive problem again ok=%v err=%v", ok, err)
	}
	if _, err := pool.Exec(ctx, `update public.items set archived_at = now() - interval '1 hour' where id = $1`, item); err != nil {
		t.Fatal(err)
	}
	if ok, err := repo.UnarchiveItem(ctx, item); err != nil || !ok {
		t.Fatalf("unarchive item ok=%v err=%v", ok, err)
	}
	if !archived("problems", problem) {
		t.Fatal("a problem archived on its own must stay archived when an item is restored")
	}
}

// Restoring a course or topic brings back the topics and items its own archive
// took down, and leaves those archived separately before it.
func TestUnarchiveCourseAndTopicRestoreWhatTheArchiveCascaded(t *testing.T) {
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
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	course := "cascade-course-" + suffix
	liveTopic, ownTopic := course+"-live", course+"-own"
	itemA, itemB, ownItem, ownTopicItem := course+"-a", course+"-b", course+"-own-item", course+"-own-topic-item"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = $1`, course)
		_, _ = pool.Exec(context.Background(), `delete from public.topics where course_id = $1`, course)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, course)
	})
	for _, step := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Course')`, []any{course}},
		{`insert into public.topics (id, course_id, title) values ($1, $3, 'Live'), ($2, $3, 'Own')`, []any{liveTopic, ownTopic, course}},
		{`insert into public.items (id, course_id, topic_id, kind, title) values
  ($1, $5, $6, 'reading', 'A'), ($2, $5, $6, 'reading', 'B'), ($3, $5, $6, 'reading', 'Own'), ($4, $5, $7, 'reading', 'Own topic')`,
			[]any{itemA, itemB, ownItem, ownTopicItem, course, liveTopic, ownTopic}},
		// Archived on their own before the course archive.
		{`update public.topics set archived_at = now() - interval '1 day' where id = $1`, []any{ownTopic}},
		{`update public.items set archived_at = now() - interval '1 day' where id in ($1, $2)`, []any{ownItem, ownTopicItem}},
	} {
		if _, err := pool.Exec(ctx, step.sql, step.args...); err != nil {
			t.Fatalf("%v\n%s", err, step.sql)
		}
	}
	repo := NewRepository(database.NewDB(pool))
	t.Cleanup(invalidateCatalogCache)
	archived := func(table, id string) bool {
		t.Helper()
		var at *time.Time
		if err := pool.QueryRow(ctx, `select archived_at from public.`+table+` where id = $1`, id).Scan(&at); err != nil {
			t.Fatal(err)
		}
		return at != nil
	}
	stayArchived := func(when string) {
		t.Helper()
		if !archived("topics", ownTopic) || !archived("items", ownItem) || !archived("items", ownTopicItem) {
			t.Fatalf("%s: rows archived on their own must stay archived", when)
		}
	}

	if ok, err := repo.ArchiveCourse(ctx, course); err != nil || !ok {
		t.Fatalf("archive course ok=%v err=%v", ok, err)
	}
	if !archived("topics", liveTopic) || !archived("items", itemA) || !archived("items", itemB) {
		t.Fatal("archiving the course must archive its topics and items")
	}
	if ok, err := repo.UnarchiveCourse(ctx, course); err != nil || !ok {
		t.Fatalf("unarchive course ok=%v err=%v", ok, err)
	}
	if archived("courses", course) || archived("topics", liveTopic) || archived("items", itemA) || archived("items", itemB) {
		t.Fatal("restoring the course must restore the topics and items its archive took down")
	}
	stayArchived("course restore")
	if ok, err := repo.UnarchiveCourse(ctx, course); err != nil || ok {
		t.Fatalf("unarchiving a live course ok=%v err=%v, want false", ok, err)
	}

	if ok, err := repo.ArchiveTopic(ctx, liveTopic); err != nil || !ok {
		t.Fatalf("archive topic ok=%v err=%v", ok, err)
	}
	if ok, err := repo.UnarchiveTopic(ctx, liveTopic); err != nil || !ok {
		t.Fatalf("unarchive topic ok=%v err=%v", ok, err)
	}
	if archived("topics", liveTopic) || archived("items", itemA) || archived("items", itemB) {
		t.Fatal("restoring the topic must restore the items its archive took down")
	}
	stayArchived("topic restore")
	if ok, err := repo.UnarchiveTopic(ctx, liveTopic); err != nil || ok {
		t.Fatalf("unarchiving a live topic ok=%v err=%v, want false", ok, err)
	}
}
