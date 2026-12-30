//go:build integration

package feedback

import (
	"context"
	"errors"
	"os"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Two requests carrying one reply key (a double click, a retry after a lost
// response) store one reply and count it once, even when they race; the
// second gets the stored reply back marked as a replay.
func TestReplyIdempotencyKeyStoresOneReplyPostgres(t *testing.T) {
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
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where description like 'idem347 %'`)
	}
	cleanup()
	t.Cleanup(cleanup)
	repo := NewRepository(database.NewDB(pool))
	n, err := normalize(SubmitInput{Kind: "bug", Message: "idem347 the run button does nothing", App: "pad"})
	if err != nil {
		t.Fatal(err)
	}
	item, err := repo.Create(ctx, n, nil, "ua", "127.0.0.1")
	if err != nil {
		t.Fatal(err)
	}

	reply := Reply{AuthorRole: "operator", AuthorName: "Ops", Body: "try a hard refresh", idempotencyKey: "key-347"}
	var wg sync.WaitGroup
	results := make([]Reply, 4)
	errs := make([]error, 4)
	for i := range results {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			results[i], errs[i] = repo.AddReply(ctx, item.ID, reply)
		}(i)
	}
	wg.Wait()
	fresh := 0
	for i, err := range errs {
		if err != nil {
			t.Fatalf("attempt %d: %v", i, err)
		}
		if !results[i].replayed {
			fresh++
		}
		if results[i].ID != results[0].ID {
			t.Fatalf("attempt %d returned reply %s, want %s", i, results[i].ID, results[0].ID)
		}
	}
	if fresh != 1 {
		t.Fatalf("%d attempts stored a reply, want exactly 1", fresh)
	}
	var stored, counted int
	if err := pool.QueryRow(ctx, `
select (select count(*) from platform.feedback_ticket_comments where ticket_id = $1), reply_count
from platform.feedback_tickets where id = $1`, item.ID).Scan(&stored, &counted); err != nil {
		t.Fatal(err)
	}
	if stored != 1 || counted != 1 {
		t.Fatalf("stored %d replies, reply_count %d; want 1 and 1", stored, counted)
	}

	other := reply
	other.Body = "a different message"
	if _, err := repo.AddReply(ctx, item.ID, other); !errors.Is(err, errReplyKeyReused) {
		t.Fatalf("same key, different message: err = %v, want errReplyKeyReused", err)
	}
	// Keyless replies are unconstrained, as before.
	for i := 0; i < 2; i++ {
		if _, err := repo.AddReply(ctx, item.ID, Reply{AuthorRole: "operator", AuthorName: "Ops", Body: "ping"}); err != nil {
			t.Fatal(err)
		}
	}
	if err := pool.QueryRow(ctx, `select count(*) from platform.feedback_ticket_comments where ticket_id = $1`, item.ID).Scan(&stored); err != nil || stored != 3 {
		t.Fatalf("keyless replies stored = %d, %v; want 3", stored, err)
	}
}
