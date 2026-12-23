//go:build integration

package learning

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The PUT /api/notes upsert is the sync path every device runs on each typing
// pause. If it ever rewrote archived_at, an archive made on one device would be
// undone by the next autosave from another, so the flag is pinned against the
// real upsert here: an edit keeps it, a restore clears it, neither moves
// updated_at.
func TestNoteArchiveSurvivesTheSyncUpsert(t *testing.T) {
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
	var owner string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Note archive owner', false) returning id::text`).Scan(&owner); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, owner)
	}()
	repo := TestRepository(database.NewDB(pool))

	t0 := time.Date(2026, 10, 1, 9, 0, 0, 0, time.UTC)
	if _, err := repo.UpsertNotes(ctx, owner, []NoteDTO{{ItemID: "two-sum", Kind: "note", Body: "v1", UpdatedAt: t0}}); err != nil {
		t.Fatal(err)
	}
	if _, ok, err := repo.UpdateNoteArchived(ctx, owner, "two-sum", "edge_cases", true); ok || err != nil {
		t.Fatalf("archiving a missing kind: ok=%v err=%v", ok, err)
	}
	at, ok, err := repo.UpdateNoteArchived(ctx, owner, "two-sum", "note", true)
	if err != nil || !ok || at == nil {
		t.Fatalf("archive: at=%v ok=%v err=%v", at, ok, err)
	}

	t1 := t0.Add(time.Hour)
	if _, err := repo.UpsertNotes(ctx, owner, []NoteDTO{{ItemID: "two-sum", Kind: "note", Body: "v2", UpdatedAt: t1}}); err != nil {
		t.Fatal(err)
	}
	rows, err := repo.ListNotes(ctx, owner, 10)
	if err != nil || len(rows) != 1 {
		t.Fatalf("list: %+v %v", rows, err)
	}
	if rows[0].Body != "v2" || rows[0].ArchivedAt == nil || !rows[0].ArchivedAt.Equal(*at) {
		t.Fatalf("an edit cleared or moved the archive: %+v (archived at %v)", rows[0], at)
	}
	if !rows[0].UpdatedAt.Equal(t1) {
		t.Fatalf("updatedAt = %v, want %v", rows[0].UpdatedAt, t1)
	}

	if at, ok, err := repo.UpdateNoteArchived(ctx, owner, "two-sum", "note", false); err != nil || !ok || at != nil {
		t.Fatalf("restore: at=%v ok=%v err=%v", at, ok, err)
	}
	page, err := repo.ListNotesPage(ctx, owner, nil, 10)
	if err != nil || len(page) != 1 || page[0].ArchivedAt != nil || !page[0].UpdatedAt.Equal(t1) {
		t.Fatalf("restored page: %+v %v", page, err)
	}
}
