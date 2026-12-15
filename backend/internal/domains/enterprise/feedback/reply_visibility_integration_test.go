//go:build integration

package feedback

import (
	"context"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ERP operators write internal notes, and void or archive comments, in the
// same table the reporter's thread is read from. None of those may reach the
// reporter's GET /api/feedback/mine.
func TestListRepliesLeavesOutERPInternalAndRetractedCommentsPostgres(t *testing.T) {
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
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from crm_ops.tickets where ticket_origin = 'product_feedback' and description like 'replyvis %'`)
	}
	cleanup()
	t.Cleanup(cleanup)
	repo := NewRepository(database.NewDB(pool))
	n, err := normalize(SubmitInput{Kind: "bug", Message: "replyvis the export hangs", App: "pad"})
	if err != nil {
		t.Fatal(err)
	}
	item, err := repo.Create(ctx, n, nil, "ua", "127.0.0.1")
	if err != nil {
		t.Fatal(err)
	}
	visible, err := repo.AddReply(ctx, item.ID, Reply{AuthorRole: "operator", AuthorName: "Ops", Body: "fixed in the next release"})
	if err != nil {
		t.Fatal(err)
	}
	for _, column := range []string{"internal", "voided", "archived"} {
		if _, err := pool.Exec(ctx, `
insert into crm_ops.ticket_comments (ticket_id, author_role, body, `+column+`)
values ($1, 'operator', 'staff only', true)`, item.ID); err != nil {
			t.Fatal(err)
		}
	}

	byID, err := repo.ListReplies(ctx, []string{item.ID})
	if err != nil {
		t.Fatal(err)
	}
	thread := byID[item.ID]
	if len(thread) != 1 || thread[0].ID != visible.ID {
		t.Fatalf("thread = %+v, want only the operator reply %s", thread, visible.ID)
	}
}
