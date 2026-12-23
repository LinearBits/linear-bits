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
	ctx, pool, store := openRoomStoreTestDB(t)
	for _, kind := range []string{"interview", "workspace"} {
		t.Run(kind, func(t *testing.T) {
			code, owner, visitor := seedRoomBoard(t, ctx, pool, kind)
			if room, banned, err := store.Admission(ctx, code, "", false); room != nil || banned || err != nil {
				t.Fatalf("guest lookup with only a %s board = (%+v, %t, %v), want (nil, false, nil)", kind, room, banned, err)
			}
			if err := store.Ban(ctx, code, visitor); err != nil {
				t.Fatal(err)
			}
			for range 2 {
				if room, banned, err := store.Admission(ctx, code, owner, true); err != nil || room == nil || room.Owner != owner || banned {
					t.Fatalf("room claim = (%+v, %t, %v), want the room owner", room, banned, err)
				}
			}
			if _, banned, err := store.Admission(ctx, code, visitor, false); banned || err != nil {
				t.Fatalf("visitor admission after a ban with no room = (%t, %v), want (false, nil)", banned, err)
			}
			if err := store.Ban(ctx, code, visitor); err != nil {
				t.Fatal(err)
			}
			if _, banned, err := store.Admission(ctx, code, visitor, false); !banned || err != nil {
				t.Fatalf("visitor admission after a room ban = (%t, %v), want (true, nil)", banned, err)
			}
			if err := store.UpdateLocked(ctx, code, owner, true); err != nil {
				t.Fatal(err)
			}
			if changed, err := store.UpdateClosed(ctx, code, owner, true); !changed || err != nil {
				t.Fatalf("close room = (%t, %v)", changed, err)
			}
			var locked, closed bool
			if err := pool.QueryRow(ctx, `select locked, closed from crm_ops.collab_boards
				where room_code = $1 and board_kind = $2`, code, kind).Scan(&locked, &closed); err != nil || locked || closed {
				t.Fatalf("separate %s policy = (%t, %t, %v), want unchanged", kind, locked, closed, err)
			}
		})
	}
}

// A saved canvas is live under its own room code, so its owner, bans, lock and
// closing govern that room before anyone opens it as one.
func TestPgRoomStoreAdmitsToASavedCanvasAsItsOwnersRoom(t *testing.T) {
	ctx, pool, store := openRoomStoreTestDB(t)
	code, owner, visitor := seedRoomBoard(t, ctx, pool, "canvas")
	if room, banned, err := store.Admission(ctx, code, "", false); err != nil || room == nil || *room != (Room{Owner: owner}) || banned {
		t.Fatalf("guest lookup = (%+v, %t, %v), want the canvas owner's open room", room, banned, err)
	}
	if room, _, err := store.Admission(ctx, code, visitor, true); err != nil || room == nil || room.Owner != owner {
		t.Fatalf("visitor claim = (%+v, %v), want the canvas owner to keep the room", room, err)
	}
	if changed, err := store.UpdateClosed(ctx, code, visitor, true); changed || err != nil {
		t.Fatalf("visitor closing the room = (%t, %v), want (false, nil)", changed, err)
	}
	if err := store.Ban(ctx, code, visitor); err != nil {
		t.Fatal(err)
	}
	if _, banned, err := store.Admission(ctx, code, visitor, false); !banned || err != nil {
		t.Fatalf("visitor admission after a ban = (%t, %v), want (true, nil)", banned, err)
	}
	if err := store.UpdateLocked(ctx, code, owner, true); err != nil {
		t.Fatal(err)
	}
	if changed, err := store.UpdateClosed(ctx, code, owner, true); !changed || err != nil {
		t.Fatalf("close room = (%t, %v)", changed, err)
	}
	if room, _, err := store.Admission(ctx, code, "", false); err != nil || room == nil || *room != (Room{Owner: owner, Locked: true, Closed: true}) {
		t.Fatalf("guest lookup after closing = (%+v, %v), want it locked and closed", room, err)
	}
}

func openRoomStoreTestDB(t *testing.T) (context.Context, *pgxpool.Pool, *PgRoomStore) {
	t.Helper()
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
	return ctx, pool, NewRoomStore(database.NewDB(pool), WithRoomClaimGuards(testRoomClaimGuards()))
}

// seedRoomBoard stores one board of kind under a fresh room code.
func seedRoomBoard(t *testing.T, ctx context.Context, pool *pgxpool.Pool, kind string) (code, owner, visitor string) {
	t.Helper()
	code, owner, visitor = "admission-"+uuid.NewString(), uuid.NewString(), uuid.NewString()
	if _, err := pool.Exec(ctx, `insert into public.profiles (id) values ($1::uuid), ($2::uuid)`, owner, visitor); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, `delete from public.profiles where id in ($1::uuid, $2::uuid)`, owner, visitor); err != nil {
			t.Error(err)
		}
	})
	if _, err := pool.Exec(ctx, `insert into crm_ops.collab_boards (board_kind, room_code, owner_profile_id)
		values ($1, $2, $3::uuid)`, kind, code, owner); err != nil {
		t.Fatal(err)
	}
	return code, owner, visitor
}
