package content

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// CountCourses returns the row count of public.courses within tx.
func CountCourses(ctx context.Context, tx pgx.Tx) (int64, error) {
	var n int64
	err := tx.QueryRow(ctx, `select count(*)::bigint from public.courses`).Scan(&n)
	return n, err
}

// CountPatternCards returns the row count of public.pattern_cards within tx.
func CountPatternCards(ctx context.Context, tx pgx.Tx) (int64, error) {
	var n int64
	err := tx.QueryRow(ctx, `select count(*)::bigint from public.pattern_cards`).Scan(&n)
	return n, err
}

// CountMemoryRoomSpecs returns the row count of public.memory_room_specs within tx.
func CountMemoryRoomSpecs(ctx context.Context, tx pgx.Tx) (int64, error) {
	var n int64
	err := tx.QueryRow(ctx, `select count(*)::bigint from public.memory_room_specs`).Scan(&n)
	return n, err
}

// SeedInventoryStats reports live row counts and memory-room source digest
// state for content-owned seed tables.
func SeedInventoryStats(ctx context.Context, pool *pgxpool.Pool) (courses, patternCards, memoryRoomSpecs int64, digestCount int, digest string, err error) {
	err = pool.QueryRow(ctx, `
select
  (select count(*)::bigint from public.courses),
  (select count(*)::bigint from public.pattern_cards),
  (select count(*)::bigint from public.memory_room_specs),
  (select count(distinct source_digest)::int from public.memory_room_specs),
  (select coalesce(min(source_digest), '') from public.memory_room_specs)
`).Scan(&courses, &patternCards, &memoryRoomSpecs, &digestCount, &digest)
	return courses, patternCards, memoryRoomSpecs, digestCount, digest, err
}
