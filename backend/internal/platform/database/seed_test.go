package database

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestApplyLiveSeedInventoryOverridesLedgerCounts(t *testing.T) {
	states := map[string]SeedState{
		SeedAchievementsName: {RowCount: 99, ChecksumCurrent: true},
		SeedContentName:      {RowCount: 99, ChecksumCurrent: true},
		SeedEnrichmentName:   {RowCount: 99, ChecksumCurrent: true},
		SeedMemoryRoomsName:  {RowCount: 99, ChecksumCurrent: true},
	}
	applyLiveSeedInventory(states, seedInventory{
		achievementsRows:  21,
		contentRows:       26,
		enrichmentRows:    35,
		memoryRoomRows:    MemoryRoomSpecCount,
		memoryRoomAssets:  MemoryRoomPublishedAssetCount,
		memoryRoomDigests: 1,
		memoryRoomDigest:  MemoryRoomSeedSourceDigest,
	})
	for name, want := range map[string]int64{
		SeedAchievementsName: 21,
		SeedContentName:      26,
		SeedEnrichmentName:   35,
		SeedMemoryRoomsName:  MemoryRoomSpecCount,
	} {
		if got := states[name].RowCount; got != want {
			t.Errorf("%s live row count = %d, want %d", name, got, want)
		}
	}
	stale := states
	applyLiveSeedInventory(stale, seedInventory{
		memoryRoomRows:    MemoryRoomSpecCount,
		memoryRoomAssets:  MemoryRoomPublishedAssetCount - 1,
		memoryRoomDigests: 1,
		memoryRoomDigest:  MemoryRoomSeedSourceDigest,
	})
	if stale[SeedMemoryRoomsName].ChecksumCurrent {
		t.Fatal("missing Memory Room asset remained current")
	}
	stale[SeedMemoryRoomsName] = SeedState{ChecksumCurrent: true}
	applyLiveSeedInventory(stale, seedInventory{
		memoryRoomRows:    MemoryRoomSpecCount,
		memoryRoomAssets:  MemoryRoomPublishedAssetCount,
		memoryRoomDigests: 1,
		memoryRoomDigest:  "stale",
	})
	if stale[SeedMemoryRoomsName].ChecksumCurrent {
		t.Fatal("stale live Memory Room digest remained current")
	}
}

// TestSeedContentReconcilesPopulatedCatalog documents the idempotent seed contract.
func TestSeedContentReconcilesPopulatedCatalog(t *testing.T) {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		t.Skip("DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	var n int
	if err := pool.QueryRow(ctx, `select count(*)::int from public.courses`).Scan(&n); err != nil {
		t.Skipf("courses table unavailable: %v", err)
	}
	if n == 0 {
		t.Skip("catalog empty — reconciliation only meaningful when populated")
	}
	result, err := SeedContentWithResult(ctx, pool)
	if err != nil {
		t.Fatalf("SeedContentWithResult: %v", err)
	}
	if result.Status != "applied" && result.Status != "skipped" {
		t.Fatalf("content seed status = %q, want applied or skipped", result.Status)
	}
	var after int
	if err := pool.QueryRow(ctx, `select count(*)::int from public.courses`).Scan(&after); err != nil {
		t.Fatal(err)
	}
	if after != n {
		t.Fatalf("course count changed %d → %d (seed was destructive)", n, after)
	}
}
