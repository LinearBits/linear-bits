//go:build integration

package collab

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The unit tests drive the batching through a fake. This one proves the
// statement itself: the ctid-bounded DELETE, the updated_at ordering, and the
// LIMIT are all in the SQL, not in Go.
//
// Run: TEST_DATABASE_URL=postgres://... go test -tags=integration ./internal/domains/collab/collab/
const yjsSweepPrefix = "TESTSWEEP-"

func seedIdleDocument(t *testing.T, ctx context.Context, pool *pgxpool.Pool, name string, age time.Duration) {
	t.Helper()
	if _, err := pool.Exec(ctx,
		`insert into collab.yjs_documents (name, data, updated_at) values ($1, $2, now() - $3::interval)
		 on conflict (name) do update set updated_at = excluded.updated_at`,
		yjsSweepPrefix+name, []byte{0x01}, age.String(),
	); err != nil {
		t.Fatal(err)
	}
}

func remainingSweepDocuments(t *testing.T, ctx context.Context, pool *pgxpool.Pool) []string {
	t.Helper()
	rows, err := pool.Query(ctx,
		`select name from collab.yjs_documents where name like $1 order by name`, yjsSweepPrefix+"%")
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var names []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			t.Fatal(err)
		}
		names = append(names, name)
	}
	return names
}

func TestDeleteDocumentsIdleSinceReclaimsOnlyStaleBoards(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	if err := database.Migrate(ctx, pool); err != nil {
		pool.Close()
		t.Fatal(err)
	}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from collab.yjs_documents where name in (
			select $2 || id::text from collab.interview_sessions where room_code like $1)`,
			yjsSweepPrefix+"%", InterviewDocPrefix)
		_, _ = pool.Exec(ctx, `delete from collab.interview_sessions where room_code like $1`, yjsSweepPrefix+"%")
		_, _ = pool.Exec(ctx, `delete from collab.yjs_documents where name like $1`, yjsSweepPrefix+"%")
	}
	cleanup()
	// Cleanups run LIFO, so Close is registered first to run last. A
	// `defer pool.Close()` would close the pool before the cleanup ran and leave
	// the seeded rows behind — silently, since the cleanup discards its error.
	t.Cleanup(pool.Close)
	t.Cleanup(cleanup)

	seedIdleDocument(t, ctx, pool, "ancient", 220*24*time.Hour)
	seedIdleDocument(t, ctx, pool, "old", 120*24*time.Hour)
	// Untouched for a month, but a room can sit unopened for a term and still be
	// someone's only copy — the window is what decides, not "not open right now".
	seedIdleDocument(t, ctx, pool, "recent", 30*24*time.Hour)
	seedIdleDocument(t, ctx, pool, "study", 200*24*time.Hour)
	if _, err := pool.Exec(ctx,
		`insert into collab.interview_sessions (room_code, guest_token, purpose) values ($1, $2, 'study')`,
		yjsSweepPrefix+"study", yjsSweepPrefix+"study-token",
	); err != nil {
		t.Fatal(err)
	}
	// The durable copy: named by session id, which is what the client pins and
	// the only document a study board with a session ever writes to.
	var durableStudy string
	if err := pool.QueryRow(ctx,
		`insert into collab.interview_sessions (room_code, guest_token, purpose) values ($1, $2, 'study') returning id::text`,
		yjsSweepPrefix+"study-durable", yjsSweepPrefix+"study-durable-token",
	).Scan(&durableStudy); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx,
		`insert into collab.yjs_documents (name, data, updated_at) values ($1, $2, now() - interval '200 days')`,
		InterviewDocPrefix+durableStudy, []byte{0x01},
	); err != nil {
		t.Fatal(err)
	}
	// An ended interview (not a study board) with the same naming is reclaimed.
	var staleInterview string
	if err := pool.QueryRow(ctx,
		`insert into collab.interview_sessions (room_code, guest_token, purpose, status) values ($1, $2, 'interview', 'ended') returning id::text`,
		yjsSweepPrefix+"interview-stale", yjsSweepPrefix+"interview-stale-token",
	).Scan(&staleInterview); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx,
		`insert into collab.yjs_documents (name, data, updated_at) values ($1, $2, now() - interval '200 days')`,
		InterviewDocPrefix+staleInterview, []byte{0x01},
	); err != nil {
		t.Fatal(err)
	}

	store := NewYjsStore(database.NewDB(pool)).WithRoomClaimGuards(testRoomClaimGuards())
	cutoff := time.Now().UTC().Add(-90 * 24 * time.Hour)

	// A limit below the qualifying count must take the oldest first and leave the
	// rest for the next batch, or a bounded sweep could never drain a backlog.
	removed, err := store.DeleteDocumentsIdleSince(ctx, cutoff, 1)
	if err != nil {
		t.Fatal(err)
	}
	if removed != 1 {
		t.Fatalf("removed %d, want the single row the limit allowed", removed)
	}
	if got := remainingSweepDocuments(t, ctx, pool); len(got) != 3 {
		t.Fatalf("remaining = %v, want three documents", got)
	}

	removed, err = store.DeleteDocumentsIdleSince(ctx, cutoff, 500)
	if err != nil {
		t.Fatal(err)
	}
	if removed != 2 {
		t.Fatalf("removed %d, want the remaining stale room and the ended interview", removed)
	}
	got := remainingSweepDocuments(t, ctx, pool)
	if len(got) != 2 || got[0] != yjsSweepPrefix+"recent" || got[1] != yjsSweepPrefix+"study" {
		t.Fatalf("remaining = %v, want the recent and retained study documents", got)
	}
	var durableKept bool
	if err := pool.QueryRow(ctx, `select exists (select 1 from collab.yjs_documents where name = $1)`,
		InterviewDocPrefix+durableStudy).Scan(&durableKept); err != nil {
		t.Fatal(err)
	}
	if !durableKept {
		t.Fatalf("the study board's durable document %s was reclaimed", InterviewDocPrefix+durableStudy)
	}

	// Nothing left to reclaim must report zero, which is the short batch the
	// sweep stops on.
	if removed, err = store.DeleteDocumentsIdleSince(ctx, cutoff, 500); err != nil || removed != 0 {
		t.Fatalf("removed=%d err=%v, want a clean empty sweep", removed, err)
	}
}
