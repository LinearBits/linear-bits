package learning

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// TestLiveSimilarItems checks that the embedded catalog yields neighbors for a
// real item. Opt-in: LINEAR_ML_PAD_LIVE=1 + DATABASE_URL.
func TestLiveSimilarItems(t *testing.T) {
	if os.Getenv("LINEAR_ML_PAD_LIVE") != "1" {
		t.Skip("set LINEAR_ML_PAD_LIVE=1")
	}
	if os.Getenv("DATABASE_URL") == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	db, err := database.Open(ctx, config.Load().Database)
	if err != nil || db == nil {
		t.Fatalf("database.Open: %v", err)
	}
	defer db.Close()

	store := TestRepository(db)
	items, err := store.ListItemsWithEmbeddings(ctx, contentEmbeddingCatalogCap)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) < 2 {
		t.Fatalf("need >=2 embedded items, got %d", len(items))
	}
	got := similarItems(items[0], items, 4)
	if len(got) == 0 {
		t.Fatalf("similarItems returned empty for %s", items[0].ID)
	}
	t.Logf("target=%s (%s) → %d neighbors; top=%s score=%.3f",
		items[0].ID, items[0].Title, len(got), got[0].item.ID, got[0].score)
}
