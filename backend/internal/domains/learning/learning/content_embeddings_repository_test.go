package learning

import (
	"context"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func loadMarkSkippedSQL(t *testing.T) string {
	t.Helper()
	b, err := os.ReadFile("../content/ownership_embedding_ports.go")
	if err != nil {
		t.Fatal(err)
	}
	s := string(b)
	const marker = "const markItemsEmbeddingSkippedPortSQL = `"
	start := strings.Index(s, marker)
	if start < 0 {
		t.Fatal("markItemsEmbeddingSkippedPortSQL not found")
	}
	rest := s[start+len(marker):]
	end := strings.Index(rest, "`")
	if end < 0 {
		t.Fatal("unterminated markItemsEmbeddingSkippedPortSQL")
	}
	return rest[:end]
}

type editingEmbedder struct {
	fixedEmbedder
	edit func()
}

func (e editingEmbedder) Embed(ctx context.Context, inputs []string) ([][]float64, error) {
	e.edit()
	vectors := make([][]float64, len(inputs))
	for i := range vectors {
		vectors[i] = []float64{1, 0}
	}
	return vectors, nil
}

type singlePendingCatalogItem struct {
	*Repository
	id string
}

func (s singlePendingCatalogItem) ListItemsNeedingEmbedding(ctx context.Context, limit int, model string) ([]ItemEmbedSource, error) {
	items, err := s.Repository.ListItemsNeedingEmbedding(ctx, contentEmbeddingCatalogCap, model)
	for _, item := range items {
		if item.ID == s.id {
			return []ItemEmbedSource{item}, err
		}
	}
	return nil, err
}

func TestEmbeddingPassPreservesEditedContentAndModelSpaces(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	course := "!embedding-version-fixture"
	id := course + "-source"
	if _, err := pool.Exec(ctx, "insert into public.courses(id,title) values($1,'Embedding catalog consistency')", course); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, "delete from public.items where course_id=$1", course)
		_, _ = pool.Exec(ctx, "delete from public.courses where id=$1", course)
	})
	for _, suffix := range []string{"-source", "-same", "-other"} {
		if _, err := pool.Exec(ctx, `insert into public.items(id,course_id,kind,title,published_at) values($1,$2,'reading','Original title',now())`, course+suffix, course); err != nil {
			t.Fatal(err)
		}
	}
	provider := editingEmbedder{fixedEmbedder: fixedEmbedder{model: "model-a"}, edit: func() {
		if _, err := pool.Exec(ctx, "update public.items set title='New topic' where id=$1", id); err != nil {
			t.Fatal(err)
		}
	}}
	n, err := embedPendingItems(ctx, singlePendingCatalogItem{repo, id}, provider, 1)
	if err != nil {
		t.Fatal(err)
	}
	var dimensions int
	if err := pool.QueryRow(ctx, "select embedding_dimensions from public.items where id=$1", id).Scan(&dimensions); err != nil {
		t.Fatal(err)
	}
	if n != 0 || dimensions != 0 {
		t.Errorf("old response was recorded against edited content: updates=%d dimensions=%d", n, dimensions)
	}
	for _, item := range []struct{ id, model string }{{id, "model-a"}, {course + "-same", "model-a"}, {course + "-other", "model-b"}} {
		if err := repo.SaveItemEmbedding(ctx, item.id, []float64{1, 0}, item.model); err != nil {
			t.Fatal(err)
		}
	}
	items, err := repo.ListItemsWithEmbeddings(ctx, contentEmbeddingCatalogCap)
	if err != nil {
		t.Fatal(err)
	}
	var target ItemEmbedded
	var candidates []ItemEmbedded
	for _, item := range items {
		if item.ID == id {
			target = item
		}
		if item.ID == course+"-same" || item.ID == course+"-other" {
			candidates = append(candidates, item)
		}
	}
	matches := similarItems(target, candidates, 2)
	if len(matches) != 1 || matches[0].item.ID != course+"-same" {
		t.Errorf("neighbors mixed models of identical dimension: %+v", matches)
	}
}

func TestEmbeddingWorkerCanUseSingleConnection(t *testing.T) {
	repo := gradeLockTestRepo(t, 1)
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	ran, err := repo.WithEmbeddingWorkerLock(ctx, func(ctx context.Context) error {
		_, err := repo.db.Pool().Exec(ctx, "select 1")
		return err
	})
	if !ran || err != nil {
		t.Fatalf("worker could not query under its lock: ran=%v error=%v", ran, err)
	}
}

// Empty-text items used to stay pending at the front of the queue, so a batch
// made of them returned nothing and every pass stopped before the real work.
func TestListItemsNeedingEmbeddingSetsAsideEmptyTextRows(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	hasID := func(rows []ItemEmbedSource, id string) bool {
		for _, row := range rows {
			if row.ID == id {
				return true
			}
		}
		return false
	}
	courseID, topicID := "!embed-skip-course", "!embed-skip-topic"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.topics where id = $1`, topicID)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, courseID)
	})
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Embed skip course')`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title) values ($1, $2, 'Embed skip topic')`, topicID, courseID); err != nil {
		t.Fatal(err)
	}
	emptyCount := contentEmbeddingBatch*2 + 3
	for i := range emptyCount {
		if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, topic_id, kind, title, published_at, sort_order)
values ($1, $2, $3, 'reading', '  ', now(), $4)`,
			fmt.Sprintf("embed-skip-empty-%03d", i), courseID, topicID, i); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, topic_id, kind, title, published_at, sort_order)
values ('embed-skip-real', $1, $2, 'reading', 'Two Sum', now(), 1000)`, courseID, topicID); err != nil {
		t.Fatal(err)
	}

	got, err := repo.ListItemsNeedingEmbedding(ctx, contentEmbeddingBatch, "m")
	if err != nil {
		t.Fatal(err)
	}
	if !hasID(got, "embed-skip-real") {
		t.Fatalf("pending = %+v, missing the real item behind %d empty-text rows", got, emptyCount)
	}
	var skipped int
	if err := pool.QueryRow(ctx, `
select count(*) from public.items where course_id = $1 and embedding_skipped_at is not null`, courseID).Scan(&skipped); err != nil {
		t.Fatal(err)
	}
	if skipped != emptyCount {
		t.Fatalf("skipped = %d, want %d", skipped, emptyCount)
	}

	if err := repo.SaveItemEmbedding(ctx, "embed-skip-real", []float64{1}, "m"); err != nil {
		t.Fatal(err)
	}
	if got, err := repo.ListItemsNeedingEmbedding(ctx, contentEmbeddingBatch, "m"); err != nil || hasID(got, "embed-skip-real") {
		t.Fatalf("real item still pending after embedding: %+v, %v", got, err)
	}

	// A content edit that adds text clears the stamp and requeues the row.
	if _, err := pool.Exec(ctx, `update public.items set title = 'Now has text' where id = 'embed-skip-empty-000'`); err != nil {
		t.Fatal(err)
	}
	got, err = repo.ListItemsNeedingEmbedding(ctx, contentEmbeddingBatch, "m")
	if err != nil {
		t.Fatal(err)
	}
	if !hasID(got, "embed-skip-empty-000") {
		t.Fatalf("pending after edit = %+v, missing the edited row", got)
	}

	// A stamp computed from a row version that has since changed is dropped.
	tag, err := pool.Exec(ctx, loadMarkSkippedSQL(t),
		[]string{"embed-skip-empty-000"}, []string{"0"})
	if err != nil {
		t.Fatal(err)
	}
	if tag.RowsAffected() != 0 {
		t.Fatalf("stale-version stamp touched %d rows", tag.RowsAffected())
	}
}

// Content publish locks items in byte order of id. The skip stamp must lock in
// the same order: a publish holding "a" and about to lock "b" must find "b"
// free while the stamp waits on "a", instead of the stamp having grabbed "b"
// first (a deadlock Postgres resolves by killing one side).
func TestMarkItemsEmbeddingSkippedLocksInIDOrder(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	courseID := "embed-lock-course"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, courseID)
	})
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Embed lock course')`, courseID); err != nil {
		t.Fatal(err)
	}
	ids := []string{"embed-lock-b", "embed-lock-a"}
	versions := make([]string, len(ids))
	for i, id := range ids {
		if err := pool.QueryRow(ctx, `
insert into public.items (id, course_id, kind, title, published_at)
values ($1, $2, 'reading', ' ', now())
returning xmin::text`, id, courseID).Scan(&versions[i]); err != nil {
			t.Fatal(err)
		}
	}

	publish, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = publish.Rollback(context.Background()) }()
	if _, err := publish.Exec(ctx, `select 1 from public.items where id = 'embed-lock-a' for update`); err != nil {
		t.Fatal(err)
	}

	markSQL := loadMarkSkippedSQL(t)
	stamped := make(chan error, 1)
	go func() {
		tag, err := pool.Exec(ctx, markSQL, ids, versions)
		if err == nil && tag.RowsAffected() != 2 {
			err = fmt.Errorf("stamped %d rows, want 2", tag.RowsAffected())
		}
		stamped <- err
	}()
	// Wait until the stamp is blocked on the publish's lock.
	for range 200 {
		var waiting bool
		if err := pool.QueryRow(ctx, `
select exists (select 1 from pg_stat_activity
  where wait_event_type = 'Lock' and query like '%embedding_skipped_at = now()%')`).Scan(&waiting); err != nil {
			t.Fatal(err)
		}
		if waiting {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}

	if _, err := publish.Exec(ctx, `set local lock_timeout = '2s'`); err != nil {
		t.Fatal(err)
	}
	if _, err := publish.Exec(ctx, `select 1 from public.items where id = 'embed-lock-b' for update`); err != nil {
		t.Fatalf("publish could not take its next lock in id order: %v", err)
	}
	if err := publish.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if err := <-stamped; err != nil {
		t.Fatal(err)
	}
}
