//go:build integration

package app

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The worker logs a failed scan and sleeps, so a repository opened without the
// catalog port stopped every catalog embedding without failing anything.
func TestContentEmbeddingWorkerReadsTheCatalog(t *testing.T) {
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
	if _, err := NewLearningRepository(database.NewDB(pool)).ListItemsNeedingEmbedding(ctx, 1, "test-embedding-model"); err != nil {
		t.Fatalf("the embedding worker cannot read the catalog: %v", err)
	}
}
