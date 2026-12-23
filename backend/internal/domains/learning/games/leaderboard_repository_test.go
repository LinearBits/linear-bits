//go:build integration

package games

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The handler tests for /api/leaderboard/recent run against a fake store, so
// they passed while the real query failed on every call: the game filter used an
// uncast parameter in "is null", which Postgres cannot type. This exercises the
// generated SQL itself, both with and without a game filter.
//
// Integration test — skipped unless TEST_DATABASE_URL is set.
func TestLeaderboardRecentRunsWithAndWithoutAGameFilter(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	since := time.Now().Add(-24 * time.Hour)

	if _, err := repo.LeaderboardRecent(ctx, since, nil, 50); err != nil {
		t.Fatalf("unfiltered recent leaderboard: %v", err)
	}
	game := "duel"
	if _, err := repo.LeaderboardRecent(ctx, since, &game, 50); err != nil {
		t.Fatalf("game-filtered recent leaderboard: %v", err)
	}
}

// A winning participant inside the window must appear, and the game filter must
// actually exclude other games rather than being ignored once it is castable.
func TestLeaderboardRecentCountsWinsAndHonorsTheGameFilter(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	var winnerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Recent leaderboard winner', false)
returning id::text`).Scan(&winnerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, winnerID)
	}()

	// A game id no other test or seed uses, so the filter assertions below cannot
	// pick up unrelated rows from a shared database. matches.game_id carries no
	// foreign key to public.games, so no catalog row is needed.
	gameID := "leaderboard-recent-test-" + time.Now().UTC().Format("20060102150405.000000000")

	var matchID string
	if err := pool.QueryRow(ctx, `
insert into public.matches (game_id, mode, ended_at)
values ($1, 'duel', now())
returning id::text`, gameID).Scan(&matchID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.matches where id = $1`, matchID)
	}()
	if _, err := pool.Exec(ctx, `
insert into public.match_participants (match_id, profile_id, display_name, placement, score)
values ($1::uuid, $2::uuid, 'Recent leaderboard winner', 1, 100)`, matchID, winnerID); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	since := time.Now().Add(-time.Hour)

	rows, err := repo.LeaderboardRecent(ctx, since, &gameID, 50)
	if err != nil {
		t.Fatalf("filtered on the seeded game: %v", err)
	}
	if len(rows) != 1 {
		t.Fatalf("rows = %d, want exactly the seeded winner: %v", len(rows), rows)
	}
	if rows[0]["profile_id"] != winnerID {
		t.Fatalf("profile_id = %v, want %s", rows[0]["profile_id"], winnerID)
	}
	if wins, _ := rows[0]["wins"].(int64); wins != 1 {
		t.Fatalf("wins = %v, want 1", rows[0]["wins"])
	}

	otherGame := gameID + "-absent"
	otherRows, err := repo.LeaderboardRecent(ctx, since, &otherGame, 50)
	if err != nil {
		t.Fatalf("filtered on an unrelated game: %v", err)
	}
	if len(otherRows) != 0 {
		t.Fatalf("game filter ignored: got %d rows for a game with no matches", len(otherRows))
	}
}
