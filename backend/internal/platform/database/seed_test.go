package database

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func testSeedProbes() SeedProbes {
	count := func(table string) SeedRowCountProbe {
		return func(ctx context.Context, tx pgx.Tx) (int64, error) {
			var n int64
			err := tx.QueryRow(ctx, `select count(*)::bigint from `+table).Scan(&n)
			return n, err
		}
	}
	return SeedProbes{
		CountAchievements:      count("public.achievements"),
		CountCourses:           count("public.courses"),
		CountPatternCards:      count("public.pattern_cards"),
		CountMemoryRoomSpecs:   count("public.memory_room_specs"),
		CountJobtraceCompanies: count("linear_job.jobtrace_companies"),
		InspectInventory: func(ctx context.Context, pool *pgxpool.Pool) (SeedInventory, error) {
			var inv SeedInventory
			err := pool.QueryRow(ctx, `
select
  (select count(*)::bigint from public.achievements),
  (select count(*)::bigint from public.courses),
  (select count(*)::bigint from public.pattern_cards),
  (select count(*)::bigint from public.memory_room_specs),
  (select count(*)::bigint from public.memory_room_assets),
  (select count(distinct source_digest)::int from public.memory_room_specs),
  (select coalesce(min(source_digest), '') from public.memory_room_specs)
`).Scan(
				&inv.AchievementsRows,
				&inv.ContentRows,
				&inv.EnrichmentRows,
				&inv.MemoryRoomRows,
				&inv.MemoryRoomAssets,
				&inv.MemoryRoomDigests,
				&inv.MemoryRoomDigest,
			)
			return inv, err
		},
	}
}

func TestApplyLiveSeedInventoryOverridesLedgerCounts(t *testing.T) {
	states := map[string]SeedState{
		SeedAchievementsName: {RowCount: 99, ChecksumCurrent: true},
		SeedContentName:      {RowCount: 99, ChecksumCurrent: true},
		SeedEnrichmentName:   {RowCount: 99, ChecksumCurrent: true},
		SeedMemoryRoomsName:  {RowCount: 99, ChecksumCurrent: true},
	}
	applyLiveSeedInventory(states, SeedInventory{
		AchievementsRows:  21,
		ContentRows:       26,
		EnrichmentRows:    35,
		MemoryRoomRows:    MemoryRoomSpecCount,
		MemoryRoomAssets:  MemoryRoomPublishedAssetCount,
		MemoryRoomDigests: 1,
		MemoryRoomDigest:  MemoryRoomSeedSourceDigest,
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
	applyLiveSeedInventory(stale, SeedInventory{
		MemoryRoomRows:    MemoryRoomSpecCount,
		MemoryRoomAssets:  MemoryRoomPublishedAssetCount - 1,
		MemoryRoomDigests: 1,
		MemoryRoomDigest:  MemoryRoomSeedSourceDigest,
	})
	if stale[SeedMemoryRoomsName].ChecksumCurrent {
		t.Fatal("missing Memory Room asset remained current")
	}
	stale[SeedMemoryRoomsName] = SeedState{ChecksumCurrent: true}
	applyLiveSeedInventory(stale, SeedInventory{
		MemoryRoomRows:    MemoryRoomSpecCount,
		MemoryRoomAssets:  MemoryRoomPublishedAssetCount,
		MemoryRoomDigests: 1,
		MemoryRoomDigest:  "stale",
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
	result, err := SeedContentWithResult(ctx, pool, testSeedProbes())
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
