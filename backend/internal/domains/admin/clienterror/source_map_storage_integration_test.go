//go:build integration

package clienterror

import (
	"bytes"
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestErrorSourceMapsObjectStoragePostgres(t *testing.T) {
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

	const release = "bucket-map-rel-1"
	const asset = "bundle.js"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.error_source_maps where release_id = $1`, release)
	}
	cleanup()
	t.Cleanup(cleanup)

	store := &fakeSourceMapStore{durable: true}
	raw := []byte(`{"version":3,"file":"bundle.js","sources":["src/App.tsx"],"names":["App"],"mappings":"AAAA"}`)
	reordered := []byte(`{"mappings":"AAAA","names":["App"],"sources":["src/App.tsx"],"file":"bundle.js","version":3}`)
	different := []byte(`{"version":3,"file":"bundle.js","sources":["src/Other.tsx"],"names":["Other"],"mappings":"AAAA"}`)

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	res, err := InsertSourceMapTxWithStorage(ctx, tx, store, release, asset, raw)
	if err != nil || res != SourceMapInserted {
		_ = tx.Rollback(ctx)
		t.Fatalf("first insert = (%v, %v), want (Inserted, nil)", res, err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}

	var (
		dbJSON       []byte
		dbStorageKey string
		dbSHA        string
	)
	if err := pool.QueryRow(ctx, `
select source_map, coalesce(storage_key, ''), coalesce(content_sha256, '')
from platform.error_source_maps
where release_id = $1 and asset = $2`, release, asset).Scan(&dbJSON, &dbStorageKey, &dbSHA); err != nil {
		t.Fatal(err)
	}
	if dbJSON != nil {
		t.Fatalf("expected NULL source_map in Postgres, got %d bytes", len(dbJSON))
	}
	if dbStorageKey == "" || len(dbSHA) != 64 {
		t.Fatalf("unexpected metadata storage_key=%q sha=%q", dbStorageKey, dbSHA)
	}

	// Semantically identical upload must return SourceMapIdentical.
	tx, err = pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	res, err = InsertSourceMapTxWithStorage(ctx, tx, store, release, asset, reordered)
	_ = tx.Rollback(ctx)
	if err != nil || res != SourceMapIdentical {
		t.Fatalf("identical upload = (%v, %v), want (Identical, nil)", res, err)
	}

	// Conflicting upload must return SourceMapConflict.
	tx, err = pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	res, err = InsertSourceMapTxWithStorage(ctx, tx, store, release, asset, different)
	_ = tx.Rollback(ctx)
	if err != nil || res != SourceMapConflict {
		t.Fatalf("conflict upload = (%v, %v), want (Conflict, nil)", res, err)
	}

	// Load must return the exact bytes from object storage.
	loaded, err := LoadSourceMapWithStorage(ctx, pool, store, release, asset)
	if err != nil {
		t.Fatalf("LoadSourceMapWithStorage failed: %v", err)
	}
	if !bytes.Equal(loaded, raw) {
		t.Fatalf("loaded = %q, want %q", loaded, raw)
	}

	// Orphan pruning must delete both the DB row and the bucket object.
	repo := NewRepository(database.NewDB(pool), WithSourceMapStorage(store))
	removed, err := repo.DeleteOrphanSourceMaps(ctx, time.Now().UTC().Add(time.Minute), 10)
	if err != nil || removed != 1 {
		t.Fatalf("DeleteOrphanSourceMaps = (%d, %v), want (1, nil)", removed, err)
	}
	if _, stillInBucket := store.objects[dbStorageKey]; stillInBucket {
		t.Fatalf("expected bucket object %q to be deleted", dbStorageKey)
	}
}
