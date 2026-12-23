package learning

import (
	"context"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The handler-level tests in typealong_test.go run against a fake store, so
// nothing there exercises UpsertTypeAlongProgress's SQL or its pgx.Batch
// conversion — in particular, the "a batch statement matching zero rows
// (unknown/unpublished id) must skip only that id, not abort the batch"
// behavior, which depends on pgx.BatchResults semantics under a real
// connection. This runs the real repository against Postgres.

// best_progress is a fraction, not a percentage: migration 143 constrains it to
// [0, 1] and both clampTypeAlongProgress and the client's clampProgress bound it
// the same way. It is stored as `real`, so a value that is not exactly
// representable in float32 does not survive the round-trip intact — compare with
// a tolerance rather than ==.
func assertBestProgress(t *testing.T, label string, got, want float64) {
	t.Helper()
	if diff := got - want; diff > 1e-6 || diff < -1e-6 {
		t.Fatalf("%s best progress = %v, want %v", label, got, want)
	}
}

func TestCourseCompletionIgnoresRequiredItemsOutsideVisibleTopics(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Course completion visible topics")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID := "completion-course-" + suffix
	topicID := "completion-topic-" + suffix
	visibleID := "completion-visible-" + suffix
	topiclessID := "completion-topicless-" + suffix
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.course_enrollments where course_id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.lesson_reads where item_id = $1`, visibleID)
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, courseID)
	})
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Visible completion course')`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, 'Visible topic')`, topicID, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, topic_id, kind, title, published_at) values
  ($1, $2, $3, 'reading', 'Visible reading', now()),
  ($4, $2, null, 'reading', 'Topicless reading', now())`, visibleID, courseID, topicID, topiclessID); err != nil {
		t.Fatal(err)
	}
	catalog, err := content.NewRepository(database.NewDB(pool)).ContentCatalog(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var publishedItems []string
	for _, course := range catalog {
		if course.ID != courseID {
			continue
		}
		for _, topic := range course.Topics {
			for _, item := range topic.Items {
				publishedItems = append(publishedItems, item.ID)
			}
		}
	}
	if len(publishedItems) != 1 || publishedItems[0] != visibleID {
		t.Fatalf("public course items=%v, want only %s", publishedItems, visibleID)
	}
	if _, cleared, err := repo.CompleteCourseIfEligible(ctx, owner, courseID); err != nil || cleared {
		t.Fatalf("course completed before the visible reading was saved: cleared=%v err=%v", cleared, err)
	}
	if saved, err := repo.UpsertReads(ctx, owner, []LessonReadDTO{{ItemID: visibleID, ReadAt: time.Now().UTC()}}); err != nil || len(saved) != 1 {
		t.Fatalf("save visible reading: rows=%v err=%v", saved, err)
	}
	if enrollment, cleared, err := repo.CompleteCourseIfEligible(ctx, owner, courseID); err != nil || !cleared || enrollment == nil || enrollment.CompletedAt == nil {
		t.Fatalf("visible course did not complete: enrollment=%+v cleared=%v err=%v", enrollment, cleared, err)
	}
	// The course-cleared badge reads the same required set: the topic-less
	// reading held it back while the course itself completed.
	evidence, err := repo.RewardEvidence(ctx, owner, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if evidence.CoursesCompleted != 1 {
		t.Fatalf("completed course not counted as cleared: courses=%d", evidence.CoursesCompleted)
	}
}

func TestCourseCompletionAcceptsCurrentRecallWithoutVerifiedRun(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Course completion through recall")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID, topicID := "recall-course-"+suffix, "recall-topic-"+suffix
	problemID, itemID := "recall-problem-"+suffix, "recall-item-"+suffix
	pluginID := "two-sum-sorted"
	definition, ok := LookupRecallDojo(pluginID)
	if !ok {
		t.Fatal("fixture has no recall definition")
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from public.course_enrollments where course_id = $1`, courseID)
		_, _ = pool.Exec(ctx, `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(ctx, `delete from public.problems where id = $1`, problemID)
		_, _ = pool.Exec(ctx, `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(ctx, `delete from public.courses where id = $1`, courseID)
	})
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Recall course')`, []any{courseID}},
		{`insert into public.topics (id, course_id, title) values ($1, $2, 'Recall topic')`, []any{topicID, courseID}},
		{`insert into public.problems (id, plugin_id, title) values ($1, $2, 'Recall problem')`, []any{problemID, pluginID}},
		{`insert into public.items (id, course_id, topic_id, kind, problem_id, title, published_at)
		  values ($1, $2, $3, 'problem', $4, 'Recall item', now())`, []any{itemID, courseID, topicID, problemID}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatal(err)
		}
	}
	now := time.Now()
	record := func(key string) {
		t.Helper()
		if _, err := repo.UpsertAssessments(ctx, owner, []AssessmentResultDTO{{
			CheckpointID: key, BestPct: 100, Attempts: 5, PassedAt: &now, UpdatedAt: now,
		}}); err != nil {
			t.Fatal(err)
		}
	}
	stale := *definition
	stale.ContentVersion += "-stale"
	record(recallDojoAssessmentID(&stale))
	if ids, err := repo.listCompletedRecallProblemIDs(ctx, owner); err != nil || len(ids) != 0 {
		t.Fatalf("a stale assessment entered the progress projection: %v, %v", ids, err)
	}
	if _, cleared, err := repo.CompleteCourseIfEligible(ctx, owner, courseID); err != nil || cleared {
		t.Fatalf("stale recall cleared the course: %v, %v", cleared, err)
	}
	record(recallDojoAssessmentID(definition))
	if ids, err := repo.listCompletedRecallProblemIDs(ctx, owner); err != nil || len(ids) != 1 || ids[0] != pluginID {
		t.Fatalf("current recall missing from the progress projection: %v, %v", ids, err)
	}
	if enrollment, cleared, err := repo.CompleteCourseIfEligible(ctx, owner, courseID); err != nil || !cleared || enrollment == nil || enrollment.CompletedAt == nil {
		t.Fatalf("current recall did not complete the course: %+v, %v, %v", enrollment, cleared, err)
	}
	evidence, err := repo.RewardEvidence(ctx, owner, now)
	if err != nil || evidence.CoursesCompleted != 1 || evidence.AttestedSolves != 0 || evidence.TopicsMastered != 0 {
		t.Fatalf("Recall should complete the course without verified solves or mastery: %+v, %v", evidence, err)
	}
}

// The runner challenges and latches run_passed under the catalog item id, while
// 21 catalog items carry a distinct problem_id. Course completion must accept a
// verified run under either id.
func TestCourseCompletionAcceptsRunLatchedUnderItemID(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Course completion item-id run")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID := "run-course-" + suffix
	topicID := "run-topic-" + suffix
	problemID := "run-problem-" + suffix
	itemID := "run-item-" + suffix
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.course_enrollments where course_id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id = $1`, problemID)
		_, _ = pool.Exec(context.Background(), `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, courseID)
	})
	for _, stmt := range []struct {
		sql  string
		args []any
	}{
		{`insert into public.courses (id, title) values ($1, 'Run course')`, []any{courseID}},
		{`insert into public.topics (id, course_id, title) values ($1, $2, 'Run topic')`, []any{topicID, courseID}},
		{`insert into public.problems (id, title) values ($1, 'Run problem')`, []any{problemID}},
		{`insert into public.items (id, course_id, topic_id, kind, problem_id, title, published_at)
		  values ($1, $2, $3, 'problem', $4, 'Run item', now())`, []any{itemID, courseID, topicID, problemID}},
		{`insert into public.problem_progress
		  (profile_id, problem_id, attempts, correct, mastered, run_passed, run_passed_version, run_passed_at, updated_at)
		  values ($1, $2, 1, 1, true, true, '1', now(), now())`, []any{owner, itemID}},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.args...); err != nil {
			t.Fatal(err)
		}
	}
	if _, cleared, err := repo.CompleteCourseIfEligible(ctx, owner, courseID); err != nil || !cleared {
		t.Fatalf("run latched under the item id did not count: cleared=%v err=%v", cleared, err)
	}
	evidence, err := repo.RewardEvidence(ctx, owner, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if evidence.CoursesCompleted != 1 || evidence.TopicsMastered != 1 {
		t.Fatalf("rewards ignored the item-id run: courses=%d topics=%d, want 1/1",
			evidence.CoursesCompleted, evidence.TopicsMastered)
	}
	if _, err := pool.Exec(ctx, `
insert into public.problem_progress
  (profile_id, problem_id, attempts, correct, mastered, run_passed, run_passed_version, run_passed_at, updated_at)
values ($1, $2, 1, 1, true, true, '1', now(), now())`, owner, problemID); err != nil {
		t.Fatal(err)
	}
	evidence, err = repo.RewardEvidence(ctx, owner, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if evidence.SolvedProblems != 1 || evidence.AttestedSolves != 1 {
		t.Fatalf("aliased runs counted as distinct solves: solved=%d attested=%d, want 1/1",
			evidence.SolvedProblems, evidence.AttestedSolves)
	}
	if _, err := pool.Exec(ctx, `update public.items set content_version = '2' where id = $1`, itemID); err != nil {
		t.Fatal(err)
	}
	evidence, err = repo.RewardEvidence(ctx, owner, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if evidence.CoursesCompleted != 0 || evidence.TopicsMastered != 0 || evidence.AttestedSolves != 1 {
		t.Fatalf("old-version run counted as current mastery: courses=%d topics=%d attested=%d",
			evidence.CoursesCompleted, evidence.TopicsMastered, evidence.AttestedSolves)
	}
}

func typeAlongTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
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
	return pool
}

func typeAlongTestOwner(t *testing.T, pool *pgxpool.Pool, name string) string {
	t.Helper()
	var ownerID string
	if err := pool.QueryRow(context.Background(), `
insert into public.profiles (display_name, is_anonymous)
values ($1, false)
returning id::text`, name).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	})
	return ownerID
}

// typeAlongTestPublishedItem seeds a minimal published, non-archived,
// topic-less catalog item (a reading) that UpsertTypeAlongProgress's catalog
// join will find.
func typeAlongTestPublishedItem(t *testing.T, pool *pgxpool.Pool, courseID, itemID string) {
	t.Helper()
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
insert into public.courses (id, title) values ($1, 'TypeAlong batch test course')
on conflict (id) do update set archived_at = null`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, kind, title, published_at)
values ($1, $2, 'reading', 'TypeAlong batch test reading', now())
on conflict (id) do update set
  course_id = excluded.course_id, archived_at = null, published_at = now()`,
		itemID, courseID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.items where id = $1`, itemID)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, courseID)
	})
}

// TestUpsertTypeAlongProgressBatchSkipsUnknownIDsWithoutAbortingTheRest is the
// core correctness check for the pgx.Batch conversion: the query is an
// INSERT...SELECT gated on a catalog join, so an unknown/unpublished id
// produces zero rows (pgx.ErrNoRows on that one statement's result) instead of
// an error. A batch mixing a valid id with invalid ones must still upsert and
// return the valid one, not fail (or silently drop) the whole push.
func TestUpsertTypeAlongProgressBatchSkipsUnknownIDsWithoutAbortingTheRest(t *testing.T) {
	pool := typeAlongTestPool(t)
	ctx := context.Background()
	owner := typeAlongTestOwner(t, pool, "TypeAlong batch skip test")
	repo := TestRepository(database.NewDB(pool))

	courseID := "typealong-batch-course"
	knownID := "typealong-batch-known-item"
	typeAlongTestPublishedItem(t, pool, courseID, knownID)

	out, err := repo.UpsertTypeAlongProgress(ctx, owner, []TypeAlongProgressDTO{
		{ItemID: "typealong-batch-unknown-1", BestProgress: 0.5},
		{ItemID: knownID, BestProgress: 0.75},
		{ItemID: "typealong-batch-unknown-2", BestProgress: 0.125},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(out) != 1 {
		t.Fatalf("got %d rows, want exactly 1 (only the known id survives): %+v", len(out), out)
	}
	if out[0].ItemID != knownID {
		t.Fatalf("returned item = %q, want %q", out[0].ItemID, knownID)
	}
	assertBestProgress(t, "known id", out[0].BestProgress, 0.75)
}

// TestUpsertTypeAlongProgressBatchMonotonicMergeAndMultipleItems confirms the
// GREATEST(best_progress, ...) merge still holds and that a batch of several
// valid items are all upserted (not just the first/last one), once writes go
// through pgx.Batch instead of one QueryRow per item.
func TestUpsertTypeAlongProgressBatchMonotonicMergeAndMultipleItems(t *testing.T) {
	pool := typeAlongTestPool(t)
	ctx := context.Background()
	owner := typeAlongTestOwner(t, pool, "TypeAlong batch LWW test")
	repo := TestRepository(database.NewDB(pool))

	courseID := "typealong-lww-course"
	itemA := "typealong-lww-item-a"
	itemB := "typealong-lww-item-b"
	typeAlongTestPublishedItem(t, pool, courseID, itemA)
	typeAlongTestPublishedItem(t, pool, courseID, itemB)

	if _, err := repo.UpsertTypeAlongProgress(ctx, owner, []TypeAlongProgressDTO{
		{ItemID: itemA, BestProgress: 0.875},
		{ItemID: itemB, BestProgress: 0.25},
	}); err != nil {
		t.Fatal(err)
	}
	// A lower replay on item A must not regress its best_progress; item B's
	// higher push in the SAME batch must still land — proves the merge is
	// per-row within the batch, not coupled across it.
	out, err := repo.UpsertTypeAlongProgress(ctx, owner, []TypeAlongProgressDTO{
		{ItemID: itemA, BestProgress: 0.5},
		{ItemID: itemB, BestProgress: 0.75},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(out) != 2 {
		t.Fatalf("got %d rows, want 2", len(out))
	}
	byID := map[string]TypeAlongProgressDTO{}
	for _, row := range out {
		byID[row.ItemID] = row
	}
	// The earlier, higher value survives the lower replay.
	assertBestProgress(t, "item A", byID[itemA].BestProgress, 0.875)
	assertBestProgress(t, "item B", byID[itemB].BestProgress, 0.75)
}

// TestUpsertTypeAlongProgressBatchEmptyPushIsANoOp confirms a push containing
// only unresolvable ids (canonicalizes to empty, or none at all) never sends a
// batch and returns cleanly.
func TestUpsertTypeAlongProgressBatchEmptyPushIsANoOp(t *testing.T) {
	pool := typeAlongTestPool(t)
	ctx := context.Background()
	owner := typeAlongTestOwner(t, pool, "TypeAlong batch empty test")
	repo := TestRepository(database.NewDB(pool))

	out, err := repo.UpsertTypeAlongProgress(ctx, owner, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(out) != 0 {
		t.Fatalf("got %d rows for an empty push, want 0", len(out))
	}
}

// A real catalog id that merely LOOKS like a persistence key must be stored on
// itself. The Algorithm Patterns readings are named pattern-*; the old mapping
// stripped that prefix and wrote their progress onto the same-named problem (or
// dropped it when there was none).
func TestUpsertTypeAlongProgressKeepsItemsNamedLikeSurfaceKeys(t *testing.T) {
	pool := typeAlongTestPool(t)
	ctx := context.Background()
	owner := typeAlongTestOwner(t, pool, "TypeAlong surface-key test")
	repo := TestRepository(database.NewDB(pool))

	courseID := "typealong-surface-course"
	reading := "pattern-typealong-surface"
	lookalike := "typealong-surface" // what stripping "pattern-" used to produce
	typeAlongTestPublishedItem(t, pool, courseID, reading)
	typeAlongTestPublishedItem(t, pool, courseID, lookalike)

	out, err := repo.UpsertTypeAlongProgress(ctx, owner, []TypeAlongProgressDTO{
		{ItemID: reading, BestProgress: 0.5},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(out) != 1 || out[0].ItemID != reading {
		t.Fatalf("progress for %q was stored as %+v", reading, out)
	}
	assertBestProgress(t, "reading", out[0].BestProgress, 0.5)

	var onLookalike int
	if err := pool.QueryRow(ctx, `
select count(*) from public.typealong_progress where profile_id = $1 and item_id = $2`,
		owner, lookalike).Scan(&onLookalike); err != nil {
		t.Fatal(err)
	}
	if onLookalike != 0 {
		t.Fatalf("progress leaked onto %q (%d rows)", lookalike, onLookalike)
	}
}

// The mapping is only safe while no catalog id starts with a surface prefix or
// looks like a numbered lesson key. This is the tripwire for the next course
// whose ids collide, so the collision is found here and not in a learner's
// progress meter.
func TestTypeAlongSurfacePrefixesDoNotShadowCatalogIDs(t *testing.T) {
	pool := typeAlongTestPool(t)
	patterns := make([]string, 0, len(typeAlongSurfacePrefixes))
	for _, prefix := range typeAlongSurfacePrefixes {
		patterns = append(patterns, prefix+"%")
	}
	rows, err := pool.Query(context.Background(), `
select id from public.items
where archived_at is null and (id like any($1::text[]) or id ~ '^lesson-.+-[0-9]+$')
order by id limit 10`, patterns)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var shadowed []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			t.Fatal(err)
		}
		shadowed = append(shadowed, id)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if len(shadowed) > 0 {
		t.Fatalf("catalog item ids %v would be rewritten by canonicalizeTypeAlongItemID; "+
			"rename the items or drop the prefix from typeAlongSurfacePrefixes and the TS twin", shadowed)
	}
}

func TestProblemJoinsFallbackWhenItemProblemIDIsNull(t *testing.T) {
	checks := []struct {
		path   string
		marker string
		end    string
	}{
		{"../content/ownership_catalog_ports.go", "func (r *Repository) TypeAlongItemRequirements", "func (r *Repository) CourseEvidenceCatalogItems"},
		{"../content/ownership_catalog_ports.go", "func (r *Repository) RewardTopicProblemsList", "func (r *Repository) AccessibleReviewProblemIDs"},
		{"../content/ownership_embedding_ports.go", "const listItemsNeedingEmbeddingPortSQL", "func (r *Repository) SaveItemEmbedding"},
		{"../content/ownership_ports.go", "func (r *Repository) CatalogEntityVisible", "func (r *Repository) ItemVersionsAndCourses"},
	}
	for _, c := range checks {
		raw, err := os.ReadFile(c.path)
		if err != nil {
			t.Fatalf("read %s: %v", c.path, err)
		}
		all := string(raw)
		start := strings.Index(all, c.marker)
		if start < 0 {
			t.Fatalf("%s missing marker %q", c.path, c.marker)
		}
		src := all[start:]
		if end := strings.Index(src, c.end); end > 0 {
			src = src[:end]
		}
		for _, banned := range []string{
			"join public.problems p on p.id = i.problem_id",
			"on problem.id = i.problem_id",
		} {
			if strings.Contains(src, banned) {
				t.Errorf("%s (%s) still contains non-coalesced join %q", c.path, c.marker, banned)
			}
		}
		if !strings.Contains(src, "coalesce(nullif(i.problem_id, ''), i.id)") {
			t.Errorf("%s (%s) missing coalesce(nullif(i.problem_id, ''), i.id) join fallback", c.path, c.marker)
		}
	}
}
