package learning

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// CountAchievements returns the row count of public.achievements within tx.
func CountAchievements(ctx context.Context, tx pgx.Tx) (int64, error) {
	var n int64
	err := tx.QueryRow(ctx, `select count(*)::bigint from public.achievements`).Scan(&n)
	return n, err
}

// SeedInventoryStats reports live row counts for learning-owned seed tables.
func SeedInventoryStats(ctx context.Context, pool *pgxpool.Pool) (achievements, memoryRoomAssets int64, err error) {
	err = pool.QueryRow(ctx, `
select
  (select count(*)::bigint from public.achievements),
  (select count(*)::bigint from public.memory_room_assets)
`).Scan(&achievements, &memoryRoomAssets)
	return achievements, memoryRoomAssets, err
}
