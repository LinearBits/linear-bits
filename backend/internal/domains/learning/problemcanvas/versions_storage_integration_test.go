//go:build integration

package problemcanvas

import (
	"bytes"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/learning/content"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestProblemCanvasVersionsObjectStoragePostgres(t *testing.T) {
	ctx, baseRepo := openProblemCanvasTestDB(t)
	store := &fakeVersionStore{durable: true}
	repo := NewRepository(
		baseRepo.db,
		WithItemCatalog(content.NewRepository(baseRepo.db)),
		WithVersionStorage(store),
	)

	doc := []byte("yjs-study-canvas-snapshot-payload-v1")
	res, err := repo.SaveProblemCanvas(ctx, problemCanvasOwnerID, problemCanvasItems[0], doc, false, Base{}, 50)
	if err != nil || res.Status != Saved {
		t.Fatalf("SaveProblemCanvas = (%+v, %v)", res, err)
	}

	captured, err := repo.captureVersion(ctx, problemCanvasOwnerID, problemCanvasItems[0])
	if err != nil || captured == nil {
		t.Fatalf("captureVersion = (%+v, %v)", captured, err)
	}

	var (
		dbDoc        []byte
		dbStorageKey string
		dbByteSize   int
	)
	if err := repo.db.Pool().QueryRow(ctx, `
select doc, coalesce(storage_key, ''), coalesce(byte_size, 0)
from learn.problem_canvas_versions
where profile_id = $1::uuid and item_id = $2 and canvas_updated_at = $3`,
		problemCanvasOwnerID, problemCanvasItems[0], captured.CanvasUpdatedAt).
		Scan(&dbDoc, &dbStorageKey, &dbByteSize); err != nil {
		t.Fatalf("inspect version row failed: %v", err)
	}
	if dbDoc != nil {
		t.Fatalf("expected NULL doc in Postgres when durable bucket is enabled, got %d bytes", len(dbDoc))
	}
	if dbStorageKey == "" || dbByteSize != len(doc) {
		t.Fatalf("metadata = (key=%q, size=%d), want non-empty key and size=%d", dbStorageKey, dbByteSize, len(doc))
	}

	got, err := repo.getVersion(ctx, problemCanvasOwnerID, problemCanvasItems[0], captured.CanvasUpdatedAt)
	if err != nil || got == nil {
		t.Fatalf("getVersion = (%+v, %v)", got, err)
	}
	if !bytes.Equal(got.Doc, doc) {
		t.Fatalf("got doc %q, want %q", got.Doc, doc)
	}

	// Verify export hydration fills doc for bucket-stored rows.
	exported := []map[string]any{{
		"item_id":           problemCanvasItems[0],
		"canvas_updated_at": captured.CanvasUpdatedAt,
		"captured_at":       captured.CapturedAt,
		"doc":               nil,
	}}
	repo.HydrateExportedVersions(ctx, problemCanvasOwnerID, exported)
	hydrated, _ := exported[0]["doc"].([]byte)
	if !bytes.Equal(hydrated, doc) {
		t.Fatalf("hydrated doc = %q, want %q", hydrated, doc)
	}

	// Verify retention purge removes both DB row and bucket object.
	purgeFn := PurgeVersionsWithStorage(store)
	removed, err := purgeFn(ctx, database.NewDB(repo.db.Pool()), time.Now().UTC().Add(time.Minute), 10)
	if err != nil || removed != 1 {
		t.Fatalf("purge = (%d, %v), want (1, nil)", removed, err)
	}
	if _, stillInBucket := store.objects[dbStorageKey]; stillInBucket {
		t.Fatalf("expected bucket object %q to be deleted by purge", dbStorageKey)
	}

	// Capture again and verify deleteVersion and PurgeVersionsForProfile remove bucket objects.
	captured2, err := repo.captureVersion(ctx, problemCanvasOwnerID, problemCanvasItems[0])
	if err != nil || captured2 == nil {
		t.Fatalf("captureVersion #2 = (%+v, %v)", captured2, err)
	}
	var key2 string
	if err := repo.db.Pool().QueryRow(ctx, `
select storage_key from learn.problem_canvas_versions
where profile_id = $1::uuid and item_id = $2 and canvas_updated_at = $3`,
		problemCanvasOwnerID, problemCanvasItems[0], captured2.CanvasUpdatedAt).Scan(&key2); err != nil {
		t.Fatal(err)
	}
	deleted, err := repo.deleteVersion(ctx, problemCanvasOwnerID, problemCanvasItems[0], captured2.CanvasUpdatedAt)
	if err != nil || !deleted {
		t.Fatalf("deleteVersion = (%v, %v), want (true, nil)", deleted, err)
	}
	if _, stillInBucket := store.objects[key2]; stillInBucket {
		t.Fatalf("expected bucket object %q to be deleted by deleteVersion", key2)
	}

	captured3, err := repo.captureVersion(ctx, problemCanvasOwnerID, problemCanvasItems[0])
	if err != nil || captured3 == nil {
		t.Fatalf("captureVersion #3 = (%+v, %v)", captured3, err)
	}
	var key3 string
	if err := repo.db.Pool().QueryRow(ctx, `
select storage_key from learn.problem_canvas_versions
where profile_id = $1::uuid and item_id = $2 and canvas_updated_at = $3`,
		problemCanvasOwnerID, problemCanvasItems[0], captured3.CanvasUpdatedAt).Scan(&key3); err != nil {
		t.Fatal(err)
	}
	repo.PurgeVersionsForProfile(ctx, problemCanvasOwnerID)
	if _, stillInBucket := store.objects[key3]; stillInBucket {
		t.Fatalf("expected bucket object %q to be deleted by PurgeVersionsForProfile", key3)
	}
}
