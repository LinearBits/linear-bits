package learning

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

// typeAlongTestPublishedItem seeds a minimal published, non-archived,
// topic-less catalog item (a reading) that UpsertTypeAlongProgress's catalog
// join will find.
func typeAlongTestPublishedItem(t *testing.T, pool *pgxpool.Pool, courseID, itemID string) {
	t.Helper()
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
insert into learn.courses (id, title) values ($1, 'TypeAlong batch test course')
on conflict (id) do update set archived_at = null`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.items (id, course_id, kind, title, published_at)
values ($1, $2, 'reading', 'TypeAlong batch test reading', now())
on conflict (id) do update set
  course_id = excluded.course_id, archived_at = null, published_at = now()`,
		itemID, courseID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from learn.items where id = $1`, itemID)
		_, _ = pool.Exec(context.Background(), `delete from learn.courses where id = $1`, courseID)
	})
}
