package learning

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The API tests run against a fake store, so nothing there exercises the SQL.
// These run the real repository against Postgres: the CAS version check, the
// per-asset_key unique key that stops a republished plate from inheriting the
// old plate's dots, and the table's own CHECK constraints all live in the
// database, and a fake store cannot exercise any of them.

func memoryRoomAnnotationTestAudit(actorID, email string) memoryRoomAuditContext {
	return memoryRoomAuditContext{
		ActorProfileID: actorID, ActorEmail: email, ActorRole: "editor",
		IP: "127.0.0.1", UserAgent: "repository-test", RequestID: "memory-room-annotation-test",
	}
}

// Both the annotation rows and the audit trail they write, so a run leaves the
// developer database exactly as it found it.
func cleanupMemoryRoomAnnotations(t *testing.T, pool *pgxpool.Pool, itemID string) {
	t.Helper()
	t.Cleanup(func() {
		ctx := context.Background()
		_, _ = pool.Exec(
			ctx, `delete from learn.memory_room_annotations where item_id = $1`, itemID,
		)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs
where resource = 'memory_room_annotations' and record_id = $1`, itemID)
	})
}

func TestMemoryRoomAnnotationsCASAndPerPlateRevisionIsolation(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory room annotation editor")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("memory-room-annotation-cas-%d", time.Now().UnixNano())
	audit := memoryRoomAnnotationTestAudit(actorID, "room-editor@example.com")
	cleanupMemoryRoomAnnotations(t, pool, itemID)

	oldPlate := "memory-scenes/problems/arrays/" + itemID + ".aaaaaaaaaaaa.webp"
	newPlate := "memory-scenes/problems/arrays/" + itemID + ".bbbbbbbbbbbb.webp"

	first, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem", memoryRoomAnnotationWrite{
		AssetKey:    oldPlate,
		Placements:  []memoryRoomPlacement{{FactID: "anchor", X: 12.5, Y: 34}},
		SpecGrammar: "v2.0", PlateAligned: true, ExpectedVersion: 0,
	}, audit)
	if err != nil || first.Version != 1 || len(first.Placements) != 1 {
		t.Fatalf("first write row=%+v err=%v", first, err)
	}
	if first.Placements[0] != (memoryRoomPlacement{FactID: "anchor", X: 12.5, Y: 34}) {
		t.Fatalf("placement round-trip=%+v", first.Placements[0])
	}

	// A stale client that still believes no row exists must not clobber the row
	// another operator just created.
	if _, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem", memoryRoomAnnotationWrite{
		AssetKey: oldPlate, SpecGrammar: "v2.0", ExpectedVersion: 0,
	}, audit); !errors.Is(err, errMemoryRoomAnnotationConflict) {
		t.Fatalf("stale-zero write error=%v, want conflict", err)
	}
	if _, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem", memoryRoomAnnotationWrite{
		AssetKey: oldPlate, SpecGrammar: "v2.0", ExpectedVersion: 9,
	}, audit); !errors.Is(err, errMemoryRoomAnnotationConflict) {
		t.Fatalf("stale write error=%v, want conflict", err)
	}

	second, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem", memoryRoomAnnotationWrite{
		AssetKey:    oldPlate,
		Placements:  []memoryRoomPlacement{{FactID: "anchor", X: 20, Y: 40}, {FactID: "rug", X: 50, Y: 90}},
		SpecGrammar: "v2.0", PlateAligned: true, ExpectedVersion: 1,
	}, audit)
	if err != nil || second.Version != 2 || len(second.Placements) != 2 {
		t.Fatalf("second write row=%+v err=%v", second, err)
	}

	// The whole point of keying on asset_key: the re-rendered plate is a
	// different revision, so it starts at version 0 with no dots rather than
	// inheriting coordinates measured against a picture nobody is looking at.
	republished, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem", memoryRoomAnnotationWrite{
		AssetKey:    newPlate,
		Placements:  []memoryRoomPlacement{{FactID: "anchor", X: 61, Y: 20}},
		SpecGrammar: "v2.0", ExpectedVersion: 0,
	}, audit)
	if err != nil || republished.Version != 1 {
		t.Fatalf("republished write row=%+v err=%v", republished, err)
	}

	// The public mirror collapses to one row per (item, room) — the newest —
	// because the client indexes annotations by (itemId, roomId) alone.
	mirror, err := repo.ListMemoryRoomAnnotations(ctx)
	if err != nil {
		t.Fatal(err)
	}
	seen := 0
	for _, row := range mirror {
		if row.ItemID != itemID {
			continue
		}
		seen++
		if row.AssetKey != newPlate {
			t.Fatalf("mirror served %q, want the newest plate %q", row.AssetKey, newPlate)
		}
	}
	if seen != 1 {
		t.Fatalf("mirror returned %d rows for one room, want exactly 1", seen)
	}

	// Once the published inventory names the current plate, editing the
	// superseded revision (newest write) must not put its dots back on the
	// public mirror.
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from learn.memory_room_specs where item_id = $1`, itemID)
	})
	if _, err := pool.Exec(ctx, `
insert into learn.memory_room_specs
  (item_id, setting, kit, register, intensity, climb, climb_key, rug_color, rug_stripes,
   turn, oddity, probe, spec_grammar, source_digest)
values ($1, 's', 'k', 'r', 'i', 'c', 'ck', 'green', 1, 't', 'o', '{}', 'v2.0', 'test')`, itemID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.memory_room_assets
  (item_id, room_id, logical_path, asset_key, sha256, source_image_path)
values ($1, 'problem', $2, $3, $4, $5)`,
		itemID, "memory-scenes/problems/arrays/"+itemID+".webp", newPlate, strings.Repeat("b", 64),
		"problems/test/test/"+itemID+"/room.png"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem", memoryRoomAnnotationWrite{
		AssetKey:    oldPlate,
		Placements:  []memoryRoomPlacement{{FactID: "anchor", X: 5, Y: 5}},
		SpecGrammar: "v2.0", ExpectedVersion: 2,
	}, audit); err != nil {
		t.Fatalf("edit superseded plate: %v", err)
	}
	mirror, err = repo.ListMemoryRoomAnnotations(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range mirror {
		if row.ItemID == itemID && row.AssetKey != newPlate {
			t.Fatalf("mirror served superseded plate %q over the current %q", row.AssetKey, newPlate)
		}
	}

	all, err := repo.ListAllMemoryRoomAnnotations(ctx)
	if err != nil {
		t.Fatal(err)
	}
	revisions := 0
	for _, row := range all {
		if row.ItemID == itemID {
			revisions++
		}
	}
	if revisions != 2 {
		t.Fatalf("admin list returned %d revisions, want both plates", revisions)
	}

	var annotateAudits int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where resource = 'memory_room_annotations' and record_id = $1 and action = 'annotate'`, itemID,
	).Scan(&annotateAudits); err != nil {
		t.Fatal(err)
	}
	if annotateAudits != 4 {
		t.Fatalf("annotate audits=%d, want 4", annotateAudits)
	}
}

func TestMemoryRoomAnnotationsClearRemovesEveryRevisionAndAudits(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory room annotation clearer")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("memory-room-annotation-clear-%d", time.Now().UnixNano())
	audit := memoryRoomAnnotationTestAudit(actorID, "room-editor@example.com")
	audit.Reason = "plate was re-rendered"
	cleanupMemoryRoomAnnotations(t, pool, itemID)

	for _, plate := range []string{"aaaaaaaaaaaa", "bbbbbbbbbbbb"} {
		if _, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem", memoryRoomAnnotationWrite{
			AssetKey:    "memory-scenes/problems/arrays/" + itemID + "." + plate + ".webp",
			Placements:  []memoryRoomPlacement{{FactID: "anchor", X: 10, Y: 10}},
			SpecGrammar: "v2.0", ExpectedVersion: 0,
		}, audit); err != nil {
			t.Fatal(err)
		}
	}
	// A different room on the same item must survive the clear.
	if _, err := repo.PutMemoryRoomAnnotation(ctx, itemID, "problem-lighthouse", memoryRoomAnnotationWrite{
		AssetKey:    "memory-scenes/problems/arrays/" + itemID + "-lighthouse.cccccccccccc.webp",
		Placements:  []memoryRoomPlacement{{FactID: "rug", X: 50, Y: 90}},
		SpecGrammar: "v2.0", ExpectedVersion: 0,
	}, audit); err != nil {
		t.Fatal(err)
	}

	if err := repo.DeleteMemoryRoomAnnotations(ctx, itemID, "problem", audit); err != nil {
		t.Fatal(err)
	}

	var remaining int
	if err := pool.QueryRow(ctx, `
select count(*) from learn.memory_room_annotations
where item_id = $1 and room_id = 'problem'`, itemID).Scan(&remaining); err != nil {
		t.Fatal(err)
	}
	if remaining != 0 {
		t.Fatalf("%d rows survived the clear, want every revision gone", remaining)
	}
	var sibling int
	if err := pool.QueryRow(ctx, `
select count(*) from learn.memory_room_annotations
where item_id = $1 and room_id = 'problem-lighthouse'`, itemID).Scan(&sibling); err != nil {
		t.Fatal(err)
	}
	if sibling != 1 {
		t.Fatalf("sibling room rows=%d, want the clear scoped to one room", sibling)
	}

	// The removed coordinates cannot be regenerated from anything, so the audit
	// entry has to carry what was there.
	var summary, beforePayload string
	if err := pool.QueryRow(ctx, `
select summary, before_json::text from platform.audit_logs
where resource = 'memory_room_annotations' and record_id = $1 and action = 'clear'`, itemID,
	).Scan(&summary, &beforePayload); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(summary, "plate was re-rendered") || !strings.Contains(summary, "problem") {
		t.Fatalf("clear summary=%q", summary)
	}
	// `anchor` alone is not enough — it appears in the `facts` summary list that
	// every action records. What makes the entry a usable backup is the x/y of
	// each dot, which is the only copy left once the rows are gone.
	if !strings.Contains(beforePayload, `"placements"`) {
		t.Fatalf("clear audit before=%s, want the full placements array", beforePayload)
	}
	for _, want := range []string{`"x"`, `"y"`, `"factId"`} {
		if !strings.Contains(beforePayload, want) {
			t.Fatalf("clear audit before=%s, missing %s", beforePayload, want)
		}
	}

	// An ordinary write still records the readable summary, not a coordinate
	// dump — the log stays legible for the actions that can be undone by
	// writing again.
	var updatePayload string
	if err := pool.QueryRow(ctx, `
select before_json::text from platform.audit_logs
where resource = 'memory_room_annotations' and record_id = $1 and action <> 'clear'
order by created_at limit 1`, itemID,
	).Scan(&updatePayload); err == nil && strings.Contains(updatePayload, `"placements"`) {
		t.Fatalf("non-destructive audit before=%s, want the summary form", updatePayload)
	}
}

func TestMemoryRoomAnnotationsConstraintsAreEnforcedByTheDatabase(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	itemID := fmt.Sprintf("memory-room-annotation-check-%d", time.Now().UnixNano())
	cleanupMemoryRoomAnnotations(t, pool, itemID)

	// The handler validates all of these too; this proves the table is not
	// merely trusting it, so a backfill or a future admin tool cannot write a
	// row the learner client would have to defend itself against.
	cases := map[string]struct {
		roomID       string
		placements   string
		plateAligned bool
		constraint   string
	}{
		"unslugged room id": {
			roomID: "Not A Slug", placements: `[]`,
			constraint: "memory_room_annotations_room_id_check",
		},
		"placements must be an array": {
			roomID: "problem", placements: `{"factId":"anchor"}`,
			constraint: "memory_room_annotations_placements_check",
		},
		"aligned with no placements": {
			roomID: "problem", placements: `[]`, plateAligned: true,
			constraint: "memory_room_annotations_aligned_needs_placements_check",
		},
	}
	for name, tc := range cases {
		_, err := pool.Exec(ctx, `
insert into learn.memory_room_annotations
  (item_id, room_id, asset_key, placements, spec_grammar, plate_aligned)
values ($1, $2, 'memory-scenes/problems/arrays/x.aaaaaaaaaaaa.webp', $3::jsonb, 'v2.0', $4)`,
			itemID, tc.roomID, tc.placements, tc.plateAligned)
		if err == nil {
			t.Fatalf("%s: expected %s to reject the row", name, tc.constraint)
		}
		if !strings.Contains(err.Error(), tc.constraint) {
			t.Fatalf("%s: error = %v, want %s", name, err, tc.constraint)
		}
	}
}
