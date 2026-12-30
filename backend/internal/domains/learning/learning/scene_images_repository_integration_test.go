//go:build integration

package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestMemorySceneImagesObjectStoragePostgres(t *testing.T) {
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

	payload := testPNG(t, 128, 96)
	sum := sha256.Sum256(payload)
	hash := hex.EncodeToString(sum[:])

	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_scene_images where sha256 = $1`, hash)
	}
	cleanup()
	t.Cleanup(cleanup)

	store := &fakeSceneImageObjectStore{durable: true}
	repo := NewRepository(database.NewDB(pool), WithSceneImageStorage(store))

	saved, created, err := repo.SaveMemorySceneImage(ctx, memorySceneImage{
		SHA256:   hash,
		Mime:     "image/png",
		Width:    128,
		Height:   96,
		ByteSize: len(payload),
		Data:     payload,
	}, memorySceneAuditContext{})
	if err != nil {
		t.Fatalf("SaveMemorySceneImage failed: %v", err)
	}
	if !created {
		t.Fatal("expected created=true")
	}

	var (
		dbData       []byte
		dbStorageKey string
	)
	if err := pool.QueryRow(ctx, `
select data, coalesce(storage_key, '')
from learn.memory_scene_images
where sha256 = $1`, hash).Scan(&dbData, &dbStorageKey); err != nil {
		t.Fatalf("inspect row failed: %v", err)
	}
	if dbData != nil {
		t.Fatalf("expected NULL data in Postgres when durable bucket is enabled, got %d bytes", len(dbData))
	}
	if dbStorageKey != memorySceneImageStorageKey(hash, "image/png") {
		t.Fatalf("storage_key = %q, want %q", dbStorageKey, memorySceneImageStorageKey(hash, "image/png"))
	}

	loaded, err := repo.GetMemorySceneImage(ctx, saved.SHA256)
	if err != nil {
		t.Fatalf("GetMemorySceneImage failed: %v", err)
	}
	if !bytes.Equal(loaded.Data, payload) {
		t.Fatalf("loaded bytes differ: got %d bytes, want %d bytes", len(loaded.Data), len(payload))
	}
}
