//go:build integration

package collab

import (
	"context"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPgRoomStoreSeparatesRoomsFromOtherBoardKinds(t *testing.T) {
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

	code, owner, visitor := "admission-"+uuid.NewString(), uuid.NewString(), uuid.NewString()
	if _, err := pool.Exec(ctx, `insert into public.profiles (id) values ($1::uuid), ($2::uuid)`, owner, visitor); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, `delete from public.profiles where id in ($1::uuid, $2::uuid)`, owner, visitor); err != nil {
			t.Error(err)
		}
	})
	if _, err := pool.Exec(ctx, `insert into crm_ops.collab_boards (board_kind, room_code, owner_profile_id)
		values ('canvas', $1, $2::uuid)`, code, owner); err != nil {
		t.Fatal(err)
	}
	store := NewRoomStore(database.NewDB(pool))
	if room, banned, err := store.Admission(ctx, code, "", false); err != nil || room == nil || room.Owner != owner || banned {
		t.Fatalf("guest lookup with a saved canvas = (%+v, %t, %v), want canvas owner", room, banned, err)
	}
	if err := store.Ban(ctx, code, visitor); err != nil {
		t.Fatal(err)
	}
	if _, banned, err := store.Admission(ctx, code, visitor, false); !banned || err != nil {
		t.Fatalf("visitor admission after a canvas ban = (%t, %v), want (true, nil)", banned, err)
	}
	if err := store.SetLocked(ctx, code, owner, true); err != nil {
		t.Fatal(err)
	}
	if changed, err := store.SetClosed(ctx, code, owner, true); !changed || err != nil {
		t.Fatalf("close room = (%t, %v)", changed, err)
	}
	var locked, closed bool
	if err := pool.QueryRow(ctx, `select locked, closed from crm_ops.collab_boards
		where room_code = $1 and board_kind = 'canvas'`, code).Scan(&locked, &closed); err != nil || !locked || !closed {
		t.Fatalf("canvas policy = (%t, %t, %v), want locked=true closed=true", locked, closed, err)
	}
}
