//go:build integration

package learning

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Run: TEST_DATABASE_URL=postgres://... go test -tags=integration -run SyncedRecords ./internal/domains/learning/learning/
const (
	syncedRecordsOwnerID = "30000000-0000-4000-8000-000000000711"
	syncedRecordsOtherID = "30000000-0000-4000-8000-000000000712"
)

func openSyncedRecordsTestDB(t *testing.T) (context.Context, *pgxpool.Pool, *Repository) {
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
	ids := []string{syncedRecordsOwnerID, syncedRecordsOtherID}
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from learn.learner_synced_records where profile_id = any($1::uuid[])`, ids)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = any($1::uuid[])`, ids)
	}
	cleanup()
	t.Cleanup(cleanup)
	for _, id := range ids {
		if _, err := pool.Exec(ctx,
			`insert into identity.users (id, email, display_name) values ($1, $2, 'Synced Records')`,
			id, id+"@example.test"); err != nil {
			t.Fatal(err)
		}
	}
	return ctx, pool, TestRepository(database.NewDB(pool))
}

func syncedAt(minute int) time.Time {
	return time.Date(2026, 11, 22, 10, minute, 0, 0, time.UTC)
}

func TestSyncedRecordsRepositoryAgainstPostgres(t *testing.T) {
	ctx, _, repo := openSyncedRecordsTestDB(t)
	limits := DefaultSyncedRecordLimits

	saved, err := repo.SaveSyncedRecords(ctx, syncedRecordsOwnerID, SyncedCollectionScratchPads, []SyncedRecordDTO{
		{Key: "pad-1", Body: json.RawMessage(`{"title":"Heaps"}`), UpdatedAt: syncedAt(10)},
		{Key: "pad-2", Body: json.RawMessage(`{"title":"Tries"}`), UpdatedAt: syncedAt(10)},
	}, nil, limits)
	if err != nil || saved.Saved != 2 {
		t.Fatalf("first push = %+v, %v", saved, err)
	}

	// An older copy loses; a newer one wins.
	saved, err = repo.SaveSyncedRecords(ctx, syncedRecordsOwnerID, SyncedCollectionScratchPads, []SyncedRecordDTO{
		{Key: "pad-1", Body: json.RawMessage(`{"title":"stale"}`), UpdatedAt: syncedAt(5)},
		{Key: "pad-2", Body: json.RawMessage(`{"title":"Tries v2"}`), UpdatedAt: syncedAt(20)},
	}, nil, limits)
	if err != nil || saved.Saved != 1 {
		t.Fatalf("mixed push = %+v, %v", saved, err)
	}

	// A delete of a row written since the client last saw it keeps the row.
	saved, err = repo.SaveSyncedRecords(ctx, syncedRecordsOwnerID, SyncedCollectionScratchPads, nil, []SyncedRecordDeleteDTO{
		{Key: "pad-2", UpdatedAt: syncedAt(10)},
		{Key: "pad-1", UpdatedAt: syncedAt(10)},
	}, limits)
	if err != nil || saved.Deleted != 1 {
		t.Fatalf("delete push = %+v, %v", saved, err)
	}

	list, err := repo.ListSyncedRecords(ctx, syncedRecordsOwnerID, SyncedCollectionScratchPads)
	if err != nil || len(list) != 1 || list[0].Key != "pad-2" {
		t.Fatalf("list = %+v, %v", list, err)
	}
	if !strings.Contains(string(list[0].Body), "Tries v2") || !list[0].UpdatedAt.Equal(syncedAt(20)) {
		t.Fatalf("row = %s at %s", list[0].Body, list[0].UpdatedAt)
	}

	// Other accounts and other collections see nothing of it.
	for _, probe := range []struct{ owner, collection string }{
		{syncedRecordsOtherID, SyncedCollectionScratchPads},
		{syncedRecordsOwnerID, SyncedCollectionRunHistory},
	} {
		rows, err := repo.ListSyncedRecords(ctx, probe.owner, probe.collection)
		if err != nil || len(rows) != 0 {
			t.Fatalf("%s/%s = %+v, %v", probe.owner, probe.collection, rows, err)
		}
	}
}

func TestSyncedRecordsRepositoryEnforcesLimits(t *testing.T) {
	ctx, _, repo := openSyncedRecordsTestDB(t)
	tight := SyncedRecordLimits{MaxRecordBytes: 1 << 10, MaxRecords: 2, MaxCollectionBytes: 1 << 20}

	_, err := repo.SaveSyncedRecords(ctx, syncedRecordsOwnerID, SyncedCollectionTypeAlongRecord, []SyncedRecordDTO{
		{Key: "a", Body: json.RawMessage(`1`), UpdatedAt: syncedAt(1)},
		{Key: "b", Body: json.RawMessage(`2`), UpdatedAt: syncedAt(1)},
		{Key: "c", Body: json.RawMessage(`3`), UpdatedAt: syncedAt(1)},
	}, nil, tight)
	if !errors.Is(err, ErrSyncedRecordQuota) {
		t.Fatalf("over the record cap: err = %v", err)
	}
	rows, _ := repo.ListSyncedRecords(ctx, syncedRecordsOwnerID, SyncedCollectionTypeAlongRecord)
	if len(rows) != 0 {
		t.Fatalf("a rejected push left %d rows", len(rows))
	}

	_, err = repo.SaveSyncedRecords(ctx, syncedRecordsOwnerID, SyncedCollectionTypeAlongRecord, []SyncedRecordDTO{
		{Key: "nul", Body: json.RawMessage(`"\u0000"`), UpdatedAt: syncedAt(1)},
	}, nil, tight)
	if !errors.Is(err, ErrSyncedRecordInvalid) {
		t.Fatalf("unstorable jsonb: err = %v", err)
	}
}
