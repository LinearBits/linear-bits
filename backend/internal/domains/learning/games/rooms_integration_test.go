//go:build integration

package games

import (
	"context"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Renaming a lobby with {title} alone used to reset it to a private two-player
// duel, dropping it from the public list.
//
// Integration test — skipped unless TEST_DATABASE_URL is set.
func TestUpsertRoomPartialBodyKeepsSettings(t *testing.T) {
	pool := gamesTestPool(t)
	ctx := context.Background()
	repo := TestRepository(database.NewDB(pool))
	host := gamesTestProfile(t, pool, "Room partial update host")
	code := "PARTIAL" + host[:8]
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.rooms where code = $1`, code)
	})

	if _, err := repo.UpsertRoom(ctx, map[string]any{
		"code": code, "host_profile_id": host, "title": "Lobby", "mode": "ffa", "capacity": float64(4), "is_public": true,
	}); err != nil {
		t.Fatal(err)
	}
	room, err := repo.UpsertRoom(ctx, map[string]any{"code": code, "host_profile_id": host, "title": "Renamed"})
	if err != nil {
		t.Fatal(err)
	}
	if room["title"] != "Renamed" || room["mode"] != "ffa" || room["is_public"] != true || room["capacity"] != int32(4) {
		t.Fatalf("partial update reset the room: %v", room)
	}

	fresh := code + "N"
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.rooms where code = $1`, fresh)
	})
	created, err := repo.UpsertRoom(ctx, map[string]any{"code": fresh, "host_profile_id": host})
	if err != nil {
		t.Fatal(err)
	}
	if created["mode"] != "duel" || created["capacity"] != int32(2) || created["is_public"] != false {
		t.Fatalf("new room defaults = %v", created)
	}
}
