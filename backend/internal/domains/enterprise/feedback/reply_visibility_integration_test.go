//go:build integration

package feedback

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Product feedback replies live in platform.feedback_ticket_comments, physically
// separated from erp.ticket_comments so ERP internal notes, voided comments,
// and archived comments cannot mix with customer feedback threads.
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
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where description like 'replyvis %'`)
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
	var erpCols int
	if err := pool.QueryRow(ctx, `
select count(*)::int from information_schema.columns
where table_schema = 'platform'
  and table_name = 'feedback_ticket_comments'
  and column_name in ('internal', 'voided', 'archived')`).Scan(&erpCols); err != nil {
		t.Fatal(err)
	}
	if erpCols != 0 {
		t.Fatalf("platform.feedback_ticket_comments still carries %d ERP internal/voided/archived columns", erpCols)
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
