//go:build integration

package canvas

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// Deleting a canvas used to remove the canvases row and nothing else. The board
// itself lives in yjs_documents keyed by room code, with no foreign key back,
// and nothing ever removed it — so every deleted canvas leaked its bytea
// permanently, and a recycled room code would have handed the next occupant the
// deleted board.
//
// Run: TEST_DATABASE_URL=postgres://... go test -tags=integration ./internal/domains/collab/canvas/
const (
	yjsCanvasOwnerID = "30000000-0000-4000-8000-000000000210"
	yjsOtherMemberID = "30000000-0000-4000-8000-000000000212"
	yjsDeletedRoom   = "TESTROOM-DELETED-1"
	yjsKeptRoom      = "TESTROOM-KEPT-1"
	yjsSharedRoom    = "TESTROOMSHARED2"
)

func openCanvasTestDB(t *testing.T) (context.Context, *pgxpool.Pool, *Repository) {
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
	db := database.NewDB(pool)
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from collab.yjs_documents where name = any($1)`,
			[]string{yjsDeletedRoom, yjsKeptRoom, yjsSharedRoom})
		for _, id := range []string{yjsCanvasOwnerID, yjsOtherMemberID} {
			_, _ = pool.Exec(ctx, `delete from collab.collab_profiles where user_id = $1`, id)
			_, _ = pool.Exec(ctx, `delete from collab.interview_sessions where owner_profile_id = $1`, id)
			_, _ = pool.Exec(ctx, `delete from collab.collab_boards where owner_profile_id = $1`, id)
			_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, id)
		}
	}
	cleanup()
	t.Cleanup(cleanup)

	if _, err := pool.Exec(ctx,
		`insert into identity.users (id, email, display_name) values ($1, $2, 'Yjs Canvas Owner')`,
		yjsCanvasOwnerID, yjsCanvasOwnerID+"@example.test",
	); err != nil {
		t.Fatal(err)
	}
	return ctx, pool, TestRepository(db)
}

func seedRoomDocument(t *testing.T, ctx context.Context, pool *pgxpool.Pool, room string) {
	t.Helper()
	if _, err := pool.Exec(ctx,
		`insert into collab.yjs_documents (name, data, updated_at) values ($1, $2, now())
		 on conflict (name) do update set data = excluded.data, updated_at = now()`,
		room, []byte{0x01, 0x02, 0x03},
	); err != nil {
		t.Fatal(err)
	}
}

func roomDocumentExists(t *testing.T, ctx context.Context, pool *pgxpool.Pool, room string) bool {
	t.Helper()
	var exists bool
	if err := pool.QueryRow(ctx,
		`select exists (select 1 from collab.yjs_documents where name = $1)`, room,
	).Scan(&exists); err != nil {
		t.Fatal(err)
	}
	return exists
}

func TestDeleteCanvasTakesItsRoomDocumentWithIt(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	deletedRoom, keptRoom := yjsDeletedRoom, yjsKeptRoom

	doomed, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "doomed", nil, &deletedRoom)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "kept", nil, &keptRoom); err != nil {
		t.Fatal(err)
	}
	seedRoomDocument(t, ctx, pool, deletedRoom)
	seedRoomDocument(t, ctx, pool, keptRoom)

	ok, err := repo.DeleteCanvas(ctx, doomed, yjsCanvasOwnerID)
	if err != nil {
		t.Fatal(err)
	}
	if !ok {
		t.Fatal("DeleteCanvas reported no rows for a canvas it owns — the CTE broke the rows-affected count")
	}
	if roomDocumentExists(t, ctx, pool, deletedRoom) {
		t.Fatal("the deleted canvas left its board in yjs_documents")
	}
	if !roomDocumentExists(t, ctx, pool, keptRoom) {
		t.Fatal("deleting one canvas took another canvas's board with it")
	}
}

// The rows-affected contract is what handleDeleteCanvas turns into 200 vs 404,
// and the CTE rewrite is exactly the kind of change that quietly breaks it.
func TestDeleteCanvasStillReportsNotFoundForAnotherOwner(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	room := yjsKeptRoom

	id, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "kept", nil, &room)
	if err != nil {
		t.Fatal(err)
	}
	seedRoomDocument(t, ctx, pool, room)

	ok, err := repo.DeleteCanvas(ctx, id, "30000000-0000-4000-8000-000000000211")
	if err != nil {
		t.Fatal(err)
	}
	if ok {
		t.Fatal("a stranger's delete reported success")
	}
	if !roomDocumentExists(t, ctx, pool, room) {
		t.Fatal("a delete that matched no canvas still purged the board")
	}
}

// A canvas with no room code has no board to purge; the CTE's null guard must
// not turn that into a delete of every unnamed document.
func TestDeleteCanvasWithoutARoomCodeLeavesOtherDocumentsAlone(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)

	id, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "roomless", nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	seedRoomDocument(t, ctx, pool, yjsKeptRoom)

	ok, err := repo.DeleteCanvas(ctx, id, yjsCanvasOwnerID)
	if err != nil {
		t.Fatal(err)
	}
	if !ok {
		t.Fatal("deleting a roomless canvas reported no rows")
	}
	if !roomDocumentExists(t, ctx, pool, yjsKeptRoom) {
		t.Fatal("deleting a canvas with no room code purged an unrelated board")
	}
}

// A canvas saved before the server minted its codes carries the code of the
// room it was saved from, and the document under that code is that room's
// board. Deleting the canvas must not wipe a room somebody else still holds.
func TestDeleteCanvasLeavesASharedRoomsDocument(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	room := yjsSharedRoom
	if _, err := pool.Exec(ctx,
		`insert into identity.users (id, email, display_name) values ($1, $2, 'Other member')`,
		yjsOtherMemberID, yjsOtherMemberID+"@example.test",
	); err != nil {
		t.Fatal(err)
	}
	deleteLegacyCanvas := func(t *testing.T) {
		t.Helper()
		id, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "legacy", nil, &room)
		if err != nil {
			t.Fatal(err)
		}
		seedRoomDocument(t, ctx, pool, room)
		ok, err := repo.DeleteCanvas(ctx, id, yjsCanvasOwnerID)
		if err != nil || !ok {
			t.Fatalf("delete: ok=%v err=%v", ok, err)
		}
	}

	t.Run("another member's saved canvas still names the room", func(t *testing.T) {
		if _, _, err := repo.CreateCanvas(ctx, yjsOtherMemberID, "theirs", nil, &room); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(ctx, `delete from collab.collab_boards where owner_profile_id = $1`, yjsOtherMemberID)
		})
		deleteLegacyCanvas(t)
		if !roomDocumentExists(t, ctx, pool, room) {
			t.Fatal("deleting one member's canvas wiped a room another member's canvas names")
		}
	})

	t.Run("it is another member's personal room", func(t *testing.T) {
		if _, err := pool.Exec(ctx,
			`insert into collab.collab_profiles (user_id, personal_room_code) values ($1, $2)
			 on conflict (user_id) do update set personal_room_code = excluded.personal_room_code`,
			yjsOtherMemberID, room,
		); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(ctx, `delete from collab.collab_profiles where user_id = $1`, yjsOtherMemberID)
		})
		deleteLegacyCanvas(t)
		if !roomDocumentExists(t, ctx, pool, room) {
			t.Fatal("deleting a canvas wiped another member's personal room")
		}
	})

	t.Run("another member's interview holds the room", func(t *testing.T) {
		if _, err := pool.Exec(ctx, `
insert into collab.interview_sessions (owner_profile_id, title, guest_token, room_code)
values ($1, 'Their interview', md5(random()::text), $2)`, yjsOtherMemberID, room); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(ctx, `delete from collab.interview_sessions where owner_profile_id = $1`, yjsOtherMemberID)
		})
		deleteLegacyCanvas(t)
		if !roomDocumentExists(t, ctx, pool, room) {
			t.Fatal("deleting a canvas wiped another member's interview room")
		}
	})

	t.Run("the deleter's own interview holds the room", func(t *testing.T) {
		if _, err := pool.Exec(ctx, `
insert into collab.interview_sessions (owner_profile_id, title, guest_token, room_code)
values ($1, 'My interview', md5(random()::text), $2)`, yjsCanvasOwnerID, room); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(ctx, `delete from collab.interview_sessions where owner_profile_id = $1`, yjsCanvasOwnerID)
		})
		deleteLegacyCanvas(t)
		if !roomDocumentExists(t, ctx, pool, room) {
			t.Fatal("deleting a canvas wiped the deleter's own interview room")
		}
	})

	t.Run("the room is the deleter's own", func(t *testing.T) {
		if _, err := pool.Exec(ctx,
			`insert into collab.collab_profiles (user_id, personal_room_code) values ($1, $2)
			 on conflict (user_id) do update set personal_room_code = excluded.personal_room_code`,
			yjsCanvasOwnerID, room,
		); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(ctx, `delete from collab.collab_profiles where user_id = $1`, yjsCanvasOwnerID)
		})
		deleteLegacyCanvas(t)
		// Deleting a saved canvas must leave the owner's live personal room intact.
		if !roomDocumentExists(t, ctx, pool, room) {
			t.Fatal("deleting a canvas wiped the deleter's own personal room document")
		}
	})

	t.Run("the last of the deleter's canvases on a room takes it", func(t *testing.T) {
		first, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "first", nil, &room)
		if err != nil {
			t.Fatal(err)
		}
		second, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "second", nil, &room)
		if err != nil {
			t.Fatal(err)
		}
		seedRoomDocument(t, ctx, pool, room)
		if ok, err := repo.DeleteCanvas(ctx, first, yjsCanvasOwnerID); err != nil || !ok {
			t.Fatalf("delete first: ok=%v err=%v", ok, err)
		}
		if !roomDocumentExists(t, ctx, pool, room) {
			t.Fatal("deleting one canvas wiped the room its sibling still names")
		}
		if ok, err := repo.DeleteCanvas(ctx, second, yjsCanvasOwnerID); err != nil || !ok {
			t.Fatalf("delete second: ok=%v err=%v", ok, err)
		}
		if roomDocumentExists(t, ctx, pool, room) {
			t.Fatal("the last canvas on a room left its document behind")
		}
	})
}

// The legacy case no record claims: a canvas saved from a freeform /new room,
// which is neither a personal room nor an interview's. Its code was never
// minted for the canvas, so the room's board must outlive the canvas.
func TestDeleteLegacyCanvasLeavesAnUnclaimedRoomsDocument(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	room := yjsSharedRoom
	var id string
	if err := pool.QueryRow(ctx, `
insert into collab.collab_boards (owner_profile_id, title, doc, room_code)
values ($1::uuid, 'legacy', '{}'::jsonb, $2) returning id::text`, yjsCanvasOwnerID, room).Scan(&id); err != nil {
		t.Fatal(err)
	}
	seedRoomDocument(t, ctx, pool, room)
	if ok, err := repo.DeleteCanvas(ctx, id, yjsCanvasOwnerID); err != nil || !ok {
		t.Fatalf("delete: ok=%v err=%v", ok, err)
	}
	if !roomDocumentExists(t, ctx, pool, room) {
		t.Fatal("deleting a legacy canvas wiped the freeform room it was saved from")
	}
}

func TestListCanvasesPagesPastTheFirstHundred(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	if _, err := pool.Exec(ctx, `
insert into collab.collab_boards (owner_profile_id, title, doc, updated_at)
select $1::uuid, 'canvas ' || g, '{}'::jsonb, timestamptz '2026-01-01' + (g % 50) * interval '1 minute'
from generate_series(1, 130) g`, yjsCanvasOwnerID); err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	var before *CanvasCursor
	for page := 0; page < 3; page++ {
		rows, err := repo.ListCanvases(ctx, yjsCanvasOwnerID, before)
		if err != nil {
			t.Fatal(err)
		}
		for _, row := range rows {
			id := row["id"].(string)
			if seen[id] {
				t.Fatalf("canvas %s listed twice across pages", id)
			}
			seen[id] = true
		}
		if len(rows) < canvasListPage {
			break
		}
		last := rows[len(rows)-1]
		at, err := time.Parse(time.RFC3339Nano, last["updatedAt"].(string))
		if err != nil {
			t.Fatal(err)
		}
		before = &CanvasCursor{UpdatedAt: at, ID: last["id"].(string)}
	}
	if len(seen) != 130 {
		t.Fatalf("listed %d of 130 canvases across pages", len(seen))
	}
}

// Archive hides a canvas from the working list without touching it: the row,
// its stamp, and its place in the list all survive a restore, and only the
// owner can flip the flag.
func TestSetCanvasArchivedKeepsTheCanvas(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	id, updated, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "Archive me", nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok, err := repo.UpdateCanvasArchived(ctx, id, yjsOtherMemberID, true); ok || err != nil {
		t.Fatalf("non-owner archive: ok=%v err=%v", ok, err)
	}
	at, ok, err := repo.UpdateCanvasArchived(ctx, id, yjsCanvasOwnerID, true)
	if err != nil || !ok || at == nil {
		t.Fatalf("archive: at=%v ok=%v err=%v", at, ok, err)
	}
	again, _, err := repo.UpdateCanvasArchived(ctx, id, yjsCanvasOwnerID, true)
	if err != nil || again == nil || !again.Equal(*at) {
		t.Fatalf("re-archive moved the stamp: %v -> %v (%v)", at, again, err)
	}
	rows, err := repo.ListCanvases(ctx, yjsCanvasOwnerID, nil)
	if err != nil {
		t.Fatal(err)
	}
	var listed map[string]any
	for _, row := range rows {
		if row["id"] == id {
			listed = row
		}
	}
	if listed == nil || listed["archivedAt"] == nil {
		t.Fatalf("archived canvas listed as %v", listed)
	}
	if listed["updatedAt"] != updated.UTC().Format(time.RFC3339Nano) {
		t.Fatalf("archive bumped updatedAt: %v, want %v", listed["updatedAt"], updated)
	}
	at, ok, err = repo.UpdateCanvasArchived(ctx, id, yjsCanvasOwnerID, false)
	if err != nil || !ok || at != nil {
		t.Fatalf("restore: at=%v ok=%v err=%v", at, ok, err)
	}
	var archived *time.Time
	if err := pool.QueryRow(ctx, `select archived_at from collab.collab_boards where id = $1`, id).Scan(&archived); err != nil {
		t.Fatal(err)
	}
	if archived != nil {
		t.Fatalf("restored canvas still archived at %v", archived)
	}
}

// The optimistic-concurrency guard lives in the UPDATE itself: a save against
// the version the client loaded lands, a second save against that same (now
// stale) version is refused with the current updatedAt, and a stranger's
// versioned save still reads as not found rather than as a conflict.
func TestUpdateCanvasRefusesAStaleVersion(t *testing.T) {
	ctx, _, repo := openCanvasTestDB(t)
	room := yjsKeptRoom
	id, loaded, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "versioned", nil, &room)
	if err != nil {
		t.Fatal(err)
	}
	saved, ok, err := repo.UpdateCanvas(ctx, id, yjsCanvasOwnerID, []byte(`{"v":1}`), nil, nil, &loaded)
	if err != nil || !ok {
		t.Fatalf("save at the loaded version: ok=%v err=%v", ok, err)
	}
	_, ok, err = repo.UpdateCanvas(ctx, id, yjsCanvasOwnerID, []byte(`{"v":2}`), nil, nil, &loaded)
	var stale *StaleCanvasError
	if !errors.As(err, &stale) || !ok || !stale.UpdatedAt.Equal(saved) {
		t.Fatalf("stale save: ok=%v err=%v, want StaleCanvasError at %v", ok, err, saved)
	}
	got, err := repo.GetCanvas(ctx, id)
	if err != nil || got == nil || string(got.Doc) != `{"v": 1}` {
		t.Fatalf("stale save replaced the board: %+v err=%v", got, err)
	}
	if _, ok, err := repo.UpdateCanvas(ctx, id, "30000000-0000-4000-8000-000000000211", nil, nil, nil, &saved); err != nil || ok {
		t.Fatalf("stranger's versioned save: ok=%v err=%v, want not found", ok, err)
	}
}

// Saved canvases had no per-account cap: one account could POST boards in a
// loop without limit. The insert itself refuses once the owner holds the cap.
func TestCreateCanvasRefusesPastThePerAccountCap(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	if _, err := pool.Exec(ctx,
		`insert into collab.collab_boards (owner_profile_id, title, doc)
		 select $1::uuid, 'filler', '{}'::jsonb from generate_series(1, $2::int)`,
		yjsCanvasOwnerID, MaxCanvasesPerProfile-1,
	); err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "last", nil, nil); err != nil {
		t.Fatalf("the canvas at the cap was refused: %v", err)
	}
	if _, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "over", nil, nil); !errors.Is(err, ErrCanvasLimit) {
		t.Fatalf("err = %v, want ErrCanvasLimit past the cap", err)
	}
}

// collab_boards also holds the freeform-room ownership records ('room' kind)
// that carry a room's locked/closed flags. The canvas API must not see them.
func TestCanvasWritesLeaveRoomRecordsAlone(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)

	var roomRecordID string
	if err := pool.QueryRow(ctx, `
insert into collab.collab_boards (board_kind, room_code, owner_profile_id, locked)
values ('room', $1, $2, true)
returning id::text`, yjsSharedRoom, yjsCanvasOwnerID).Scan(&roomRecordID); err != nil {
		t.Fatal(err)
	}

	listed, err := repo.ListCanvases(ctx, yjsCanvasOwnerID, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(listed) != 0 {
		t.Fatalf("a room record was listed as a saved canvas: %v", listed)
	}

	title := "overwritten"
	if _, ok, err := repo.UpdateCanvas(ctx, roomRecordID, yjsCanvasOwnerID, nil, &title, nil, nil); err != nil || ok {
		t.Fatalf("UpdateCanvas on a room record: ok=%v err=%v, want not found", ok, err)
	}
	stale := time.Now().Add(-time.Hour)
	if _, ok, err := repo.UpdateCanvas(ctx, roomRecordID, yjsCanvasOwnerID, nil, &title, nil, &stale); err != nil || ok {
		t.Fatalf("guarded UpdateCanvas on a room record: ok=%v err=%v, want not found", ok, err)
	}

	if ok, err := repo.DeleteCanvas(ctx, roomRecordID, yjsCanvasOwnerID); err != nil || ok {
		t.Fatalf("DeleteCanvas on a room record: ok=%v err=%v, want not found", ok, err)
	}
	var locked bool
	if err := pool.QueryRow(ctx,
		`select locked from collab.collab_boards where id = $1::uuid and title is distinct from $2`,
		roomRecordID, title).Scan(&locked); err != nil {
		t.Fatalf("the room record was changed or deleted: %v", err)
	}
	if !locked {
		t.Fatal("the room record lost its lock")
	}
}
