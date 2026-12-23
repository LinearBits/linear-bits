package learning

import (
	"context"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type studyPullTrace struct{ sync func() }

func (tr *studyPullTrace) TraceQueryStart(ctx context.Context, _ *pgx.Conn, data pgx.TraceQueryStartData) context.Context {
	if tr.sync != nil && strings.Contains(data.SQL, "from public.memory_room_recall_attempts") {
		push := tr.sync
		tr.sync = nil
		push()
	}
	return ctx
}
func (*studyPullTrace) TraceQueryEnd(context.Context, *pgx.Conn, pgx.TraceQueryEndData) {}

func TestMemoryRoomPullReturnsOneCommittedPush(t *testing.T) {
	pool := memoryRoomTestPool(t)
	owner := memoryRoomTestOwner(t, pool, "Multi-device notes and recall")
	repo := TestRepository(database.NewDB(pool))
	ctx := t.Context()
	stamp := time.Now().UTC().Add(-time.Hour)
	write := func(body string, at time.Time) {
		t.Helper()
		if err := repo.UpsertMemoryRoomStudy(ctx, owner, MemoryRoomStudyDTO{
			Notes:  []MemoryRoomStudyNoteDTO{{ItemID: "room", Body: body, UpdatedAt: at}},
			Recall: []MemoryRoomRecallAttemptDTO{{ItemID: "room", At: stamp.UnixMilli(), Grades: []*string{&body}, UpdatedAt: at}},
		}); err != nil {
			t.Fatal(err)
		}
	}
	write("got", stamp)
	cfg := pool.Config()
	cfg.ConnConfig.Tracer = &studyPullTrace{sync: func() { write("missed", stamp.Add(time.Minute)) }}
	reader, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Close()
	pull := TestRepository(database.NewDB(reader))
	for _, want := range []string{"got", "missed"} {
		study, err := pull.ListMemoryRoomStudy(ctx, owner)
		if err != nil {
			t.Fatal(err)
		}
		if len(study.Notes) != 1 || len(study.Recall) != 1 || len(study.Recall[0].Grades) != 1 || study.Recall[0].Grades[0] == nil {
			t.Fatalf("incomplete pull: %+v", study)
		}
		if note, grade := study.Notes[0].Body, *study.Recall[0].Grades[0]; note != want || grade != want {
			t.Fatalf("partially observed push: note=%q grade=%q, want %q", note, grade, want)
		}
	}
}

// The API tests run against a fake store, so nothing there exercises the SQL.
// The last-write-wins guard, the tombstone ordering, the owner predicate and
// the per-room / per-profile pruning all live in the statements themselves.

func TestMemoryRoomStudyNotesLastWriteWinsAndTombstonesStick(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Memory room study notes test")
	repo := TestRepository(database.NewDB(pool))

	t0 := time.Now().UTC().Add(-3 * time.Hour).Truncate(time.Millisecond)
	t1, t2, t3 := t0.Add(time.Hour), t0.Add(2*time.Hour), t0.Add(150*time.Minute)
	push := func(notes ...MemoryRoomStudyNoteDTO) {
		t.Helper()
		if err := repo.UpsertMemoryRoomStudy(ctx, owner, MemoryRoomStudyDTO{Notes: notes}); err != nil {
			t.Fatal(err)
		}
	}
	note := func() MemoryRoomStudyNoteDTO {
		t.Helper()
		study, err := repo.ListMemoryRoomStudy(ctx, owner)
		if err != nil {
			t.Fatal(err)
		}
		if len(study.Notes) != 1 {
			t.Fatalf("notes = %+v, want exactly one row", study.Notes)
		}
		return study.Notes[0]
	}

	push(MemoryRoomStudyNoteDTO{ItemID: "two-sum", Body: "second device", UpdatedAt: t1})
	// A slower device pushing an OLDER edit must not overwrite the newer one.
	push(MemoryRoomStudyNoteDTO{ItemID: "two-sum", Body: "stale", UpdatedAt: t0})
	if got := note(); got.Body != "second device" || !got.UpdatedAt.Equal(t1) || got.Deleted {
		t.Fatalf("after a stale push: %+v", got)
	}
	// An equal stamp keeps the stored row — the tie the client gives the server.
	push(MemoryRoomStudyNoteDTO{ItemID: "two-sum", Body: "same instant", UpdatedAt: t1})
	if got := note(); got.Body != "second device" {
		t.Fatalf("an equal stamp overwrote the stored row: %+v", got)
	}

	// Cleared at t2: the row stays as a tombstone, and the edit a stale device
	// still holds from t1 cannot bring the note back.
	push(MemoryRoomStudyNoteDTO{ItemID: "two-sum", UpdatedAt: t2, Deleted: true})
	push(MemoryRoomStudyNoteDTO{ItemID: "two-sum", Body: "second device", UpdatedAt: t1})
	if got := note(); !got.Deleted || got.Body != "" || !got.UpdatedAt.Equal(t2) {
		t.Fatalf("a cleared note was resurrected: %+v", got)
	}
	// Written again AFTER the clear is a real rewrite, and wins.
	push(MemoryRoomStudyNoteDTO{ItemID: "two-sum", Body: "rewritten", UpdatedAt: t3})
	if got := note(); got.Deleted || got.Body != "rewritten" {
		t.Fatalf("a rewrite after the clear did not land: %+v", got)
	}
}

func TestMemoryRoomStudyIsIsolatedPerOwner(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	alice := memoryRoomTestOwner(t, pool, "Memory room study alice")
	bob := memoryRoomTestOwner(t, pool, "Memory room study bob")
	repo := TestRepository(database.NewDB(pool))
	at := time.Now().UTC().Add(-time.Hour).Truncate(time.Millisecond)
	got := "got"

	if err := repo.UpsertMemoryRoomStudy(ctx, alice, MemoryRoomStudyDTO{
		Notes: []MemoryRoomStudyNoteDTO{{ItemID: "two-sum", Body: "alice", UpdatedAt: at}},
		Recall: []MemoryRoomRecallAttemptDTO{{
			ItemID: "two-sum", At: at.UnixMilli(), Grades: []*string{&got, nil}, UpdatedAt: at,
		}},
		Drills: []MemoryRoomDrillScoreDTO{{
			ItemID: "two-sum", At: at.UnixMilli(), Kind: "dots", Score: 0.5, Rounds: 4,
		}},
	}); err != nil {
		t.Fatal(err)
	}
	// Same keys, a later stamp, another owner: must create bob's rows, not touch alice's.
	if err := repo.UpsertMemoryRoomStudy(ctx, bob, MemoryRoomStudyDTO{
		Notes: []MemoryRoomStudyNoteDTO{{ItemID: "two-sum", Body: "bob", UpdatedAt: at.Add(time.Minute)}},
		Recall: []MemoryRoomRecallAttemptDTO{{
			ItemID: "two-sum", At: at.UnixMilli(), UpdatedAt: at.Add(time.Minute), Deleted: true,
		}},
	}); err != nil {
		t.Fatal(err)
	}

	mine, err := repo.ListMemoryRoomStudy(ctx, alice)
	if err != nil {
		t.Fatal(err)
	}
	if len(mine.Notes) != 1 || mine.Notes[0].Body != "alice" {
		t.Fatalf("alice notes = %+v", mine.Notes)
	}
	if len(mine.Recall) != 1 || mine.Recall[0].Deleted || len(mine.Recall[0].Grades) != 2 ||
		mine.Recall[0].Grades[0] == nil || *mine.Recall[0].Grades[0] != "got" || mine.Recall[0].Grades[1] != nil {
		t.Fatalf("alice recall = %+v", mine.Recall)
	}
	if len(mine.Drills) != 1 || mine.Drills[0].Score != 0.5 || mine.Drills[0].Ms != nil {
		t.Fatalf("alice drills = %+v", mine.Drills)
	}
	theirs, err := repo.ListMemoryRoomStudy(ctx, bob)
	if err != nil {
		t.Fatal(err)
	}
	if len(theirs.Notes) != 1 || theirs.Notes[0].Body != "bob" || len(theirs.Drills) != 0 ||
		len(theirs.Recall) != 1 || !theirs.Recall[0].Deleted {
		t.Fatalf("bob study = %+v", theirs)
	}
}

func TestMemoryRoomRecallAttemptsAmendWithdrawAndPrunePerRoom(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Memory room study recall test")
	repo := TestRepository(database.NewDB(pool))
	base := time.Now().UTC().Add(-24 * time.Hour).Truncate(time.Millisecond)
	got, missed := "got", "missed"

	push := func(attempts ...MemoryRoomRecallAttemptDTO) {
		t.Helper()
		if err := repo.UpsertMemoryRoomStudy(ctx, owner, MemoryRoomStudyDTO{Recall: attempts}); err != nil {
			t.Fatal(err)
		}
	}
	list := func() []MemoryRoomRecallAttemptDTO {
		t.Helper()
		study, err := repo.ListMemoryRoomStudy(ctx, owner)
		if err != nil {
			t.Fatal(err)
		}
		return study.Recall
	}

	session := base.UnixMilli()
	push(MemoryRoomRecallAttemptDTO{ItemID: "two-sum", At: session, Grades: []*string{&got}, UpdatedAt: base})
	// The session amends its own row as each prompt is graded.
	push(MemoryRoomRecallAttemptDTO{
		ItemID: "two-sum", At: session, Grades: []*string{&got, &missed}, UpdatedAt: base.Add(time.Second),
	})
	if rows := list(); len(rows) != 1 || len(rows[0].Grades) != 2 {
		t.Fatalf("amended attempt = %+v", rows)
	}
	// Withdrawn, then a stale replay of the earlier grades arrives late.
	push(MemoryRoomRecallAttemptDTO{ItemID: "two-sum", At: session, UpdatedAt: base.Add(2 * time.Second), Deleted: true})
	push(MemoryRoomRecallAttemptDTO{
		ItemID: "two-sum", At: session, Grades: []*string{&got, &missed}, UpdatedAt: base.Add(time.Second),
	})
	if rows := list(); len(rows) != 1 || !rows[0].Deleted || len(rows[0].Grades) != 0 {
		t.Fatalf("a withdrawn attempt was resurrected: %+v", rows)
	}

	// One room keeps its newest 20 rows; another room's rows are untouched.
	batch := make([]MemoryRoomRecallAttemptDTO, 0, maxMemoryRoomStudyRowsPerItem+6)
	for i := 1; i <= maxMemoryRoomStudyRowsPerItem+5; i++ {
		at := base.Add(time.Duration(i) * time.Minute)
		batch = append(batch, MemoryRoomRecallAttemptDTO{
			ItemID: "two-sum", At: at.UnixMilli(), Grades: []*string{&got}, UpdatedAt: at,
		})
	}
	batch = append(batch, MemoryRoomRecallAttemptDTO{
		ItemID: "valid-anagram", At: session, Grades: []*string{&got}, UpdatedAt: base,
	})
	push(batch...)
	rows := list()
	perRoom := map[string]int{}
	oldest := int64(0)
	for _, row := range rows {
		perRoom[row.ItemID]++
		if row.ItemID == "two-sum" && (oldest == 0 || row.At < oldest) {
			oldest = row.At
		}
	}
	if perRoom["two-sum"] != maxMemoryRoomStudyRowsPerItem || perRoom["valid-anagram"] != 1 {
		t.Fatalf("rows per room = %+v", perRoom)
	}
	if want := base.Add(6 * time.Minute).UnixMilli(); oldest != want {
		t.Fatalf("oldest kept attempt = %d, want %d (the newest %d survive)", oldest, want, maxMemoryRoomStudyRowsPerItem)
	}
}

func TestMemoryRoomDrillScoresAreIdempotentAndPrunedPerRoom(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Memory room study drill test")
	repo := TestRepository(database.NewDB(pool))
	base := time.Now().UTC().Add(-24 * time.Hour).Truncate(time.Millisecond)
	ms := 4200.5

	first := MemoryRoomDrillScoreDTO{
		ItemID: "__house__", At: base.UnixMilli(), Kind: "blitz", Score: 0.75, Rounds: 12, Ms: &ms,
	}
	replay := first
	replay.Score = 0
	for _, score := range []MemoryRoomDrillScoreDTO{first, replay} {
		if err := repo.UpsertMemoryRoomStudy(ctx, owner, MemoryRoomStudyDTO{
			Drills: []MemoryRoomDrillScoreDTO{score},
		}); err != nil {
			t.Fatal(err)
		}
	}
	study, err := repo.ListMemoryRoomStudy(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	if len(study.Drills) != 1 || study.Drills[0].Score != 0.75 || study.Drills[0].Rounds != 12 ||
		study.Drills[0].Ms == nil || *study.Drills[0].Ms != ms {
		t.Fatalf("a replayed drill score was not a no-op: %+v", study.Drills)
	}

	batch := make([]MemoryRoomDrillScoreDTO, 0, maxMemoryRoomStudyRowsPerItem+5)
	for i := 1; i <= maxMemoryRoomStudyRowsPerItem+5; i++ {
		batch = append(batch, MemoryRoomDrillScoreDTO{
			ItemID: "two-sum", At: base.Add(time.Duration(i) * time.Minute).UnixMilli(),
			Kind: []string{"dots", "pairs", "blitz"}[i%3], Score: 1, Rounds: 1,
		})
	}
	if err := repo.UpsertMemoryRoomStudy(ctx, owner, MemoryRoomStudyDTO{Drills: batch}); err != nil {
		t.Fatal(err)
	}
	study, err = repo.ListMemoryRoomStudy(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	perRoom := map[string]int{}
	for _, row := range study.Drills {
		perRoom[row.ItemID]++
	}
	if perRoom["two-sum"] != maxMemoryRoomStudyRowsPerItem || perRoom["__house__"] != 1 {
		t.Fatalf("drill rows per room = %+v", perRoom)
	}
}

func TestMemoryRoomStudyTablesEnforceTheirOwnCaps(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	owner := memoryRoomTestOwner(t, pool, "Memory room study constraint test")

	// The handler validates first; these are what stops a write that bypassed it.
	for name, statement := range map[string]string{
		"note over 2000 characters": fmt.Sprintf(`
insert into public.memory_room_study_notes (profile_id, item_id, body, updated_at)
values ($1, 'two-sum', repeat('x', %d), now())`, maxMemoryRoomStudyNoteRunes+1),
		"live note with no body": `
insert into public.memory_room_study_notes (profile_id, item_id, body, updated_at)
values ($1, 'two-sum', '', now())`,
		"tombstone with a body": `
insert into public.memory_room_study_notes (profile_id, item_id, body, updated_at, deleted_at)
values ($1, 'two-sum', 'words', now(), now())`,
		"grades that are not an array": `
insert into public.memory_room_recall_attempts (profile_id, item_id, attempt_at, grades, updated_at)
values ($1, 'two-sum', 1, '{"a":1}'::jsonb, now())`,
		"unknown drill kind": `
insert into public.memory_room_drill_scores (profile_id, item_id, kind, score_at, score, rounds)
values ($1, 'two-sum', 'flash', 1, 1, 1)`,
		"drill score above one": `
insert into public.memory_room_drill_scores (profile_id, item_id, kind, score_at, score, rounds)
values ($1, 'two-sum', 'dots', 1, 1.5, 1)`,
	} {
		if _, err := pool.Exec(ctx, statement, owner); err == nil {
			t.Errorf("%s was accepted by the table", name)
		}
	}

	// Closing the account takes the study state with it.
	repo := TestRepository(database.NewDB(pool))
	at := time.Now().UTC().Add(-time.Hour).Truncate(time.Millisecond)
	if err := repo.UpsertMemoryRoomStudy(ctx, owner, MemoryRoomStudyDTO{
		Notes: []MemoryRoomStudyNoteDTO{{ItemID: "two-sum", Body: "mine", UpdatedAt: at}},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `delete from public.profiles where id = $1`, owner); err != nil {
		t.Fatal(err)
	}
	var left int
	if err := pool.QueryRow(ctx, `
select count(*) from public.memory_room_study_notes where profile_id = $1`, owner).Scan(&left); err != nil {
		t.Fatal(err)
	}
	if left != 0 {
		t.Fatalf("%d note row(s) outlived their profile", left)
	}
}
