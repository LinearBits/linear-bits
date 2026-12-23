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

// Rows without sortOrder keep file order after their existing siblings, and a
// topic whose items tie on sort_order still reorders as a neighbour swap.
func TestContentImportKeepsFileOrderPostgres(t *testing.T) {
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

	courseID, topicID := "import-order-course-test", "import-order-topic-test"
	ids := []string{"import-order-a", "import-order-b", "import-order-c"}
	cleanup := func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from billing.paywalls where ref_type = 'problem' and ref_id = any($1)`, ids)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = any($1)`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)

	rows, err := normalizeContentImport([]contentImportRow{
		{Type: "course", ID: courseID, Title: "Order"},
		{Type: "topic", ID: topicID, Title: "Topic", CourseID: courseID},
		{Type: "problem", ID: ids[0], Title: "A", CourseID: courseID, TopicID: topicID},
		{Type: "problem", ID: ids[1], Title: "B", CourseID: courseID, TopicID: topicID},
		{Type: "problem", ID: ids[2], Title: "C", CourseID: courseID, TopicID: topicID},
	})
	if err != nil {
		t.Fatal(err)
	}
	repo := TestRepository(database.NewDB(pool))
	if err := repo.ImportContent(ctx, nil, httptest.NewRequest("POST", "/api/content/admin/import", nil), rows); err != nil {
		t.Fatal(err)
	}
	order := func() []string {
		t.Helper()
		result, err := pool.Query(ctx, `select id from public.items where topic_id = $1 order by sort_order, id desc`, topicID)
		if err != nil {
			t.Fatal(err)
		}
		defer result.Close()
		var got []string
		for result.Next() {
			var id string
			if err := result.Scan(&id); err != nil {
				t.Fatal(err)
			}
			got = append(got, id)
		}
		return got
	}
	if got := order(); len(got) != 3 || got[0] != ids[0] || got[1] != ids[1] || got[2] != ids[2] {
		t.Fatalf("imported order = %v, want file order %v", got, ids)
	}

	if _, err := pool.Exec(ctx, `update public.items set sort_order = 0 where topic_id = $1`, topicID); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.ReorderItem(ctx, ids[1], 1); err != nil {
		t.Fatal(err)
	}
	if got := order(); len(got) != 3 || got[0] != ids[0] || got[1] != ids[2] || got[2] != ids[1] {
		t.Fatalf("order after moving B down = %v, want [A C B]", got)
	}
}
