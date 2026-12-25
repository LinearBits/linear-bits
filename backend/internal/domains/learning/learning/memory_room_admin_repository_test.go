package learning

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// These run the real repository against Postgres, mirroring
// memory_rooms_repository_test.go and scene_retirements_repository_test.go:
// the CAS version check, the "clear the old default" step, and the
// memory_room_overrides_one_default_per_item partial unique index all live in
// SQL, so a fake store test cannot exercise them.

func memoryRoomOverrideTestAudit(actorID, email string) memoryRoomAuditContext {
	return memoryRoomAuditContext{
		ActorProfileID: actorID, ActorEmail: email, ActorRole: "editor",
		IP: "127.0.0.1", UserAgent: "repository-test", RequestID: "memory-room-override-test",
	}
}

func TestMemoryRoomOverridesInsertOnFirstWriteThenCASConflict(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory room override editor")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("memory-room-override-cas-%d", time.Now().UnixNano())
	audit := memoryRoomOverrideTestAudit(actorID, "room-editor@example.com")
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_room_overrides where item_id = $1`, itemID)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs where resource = 'memory_rooms' and record_id = $1`, itemID)
	})

	rows, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", PublishStatus: memoryRoomUnpublished, ExpectedVersion: 0},
	}, audit)
	if err != nil || len(rows) != 1 || rows[0].Version != 1 || !rows[0].Hidden {
		t.Fatalf("first write rows=%+v err=%v", rows, err)
	}
	// `hidden` is computed from the status in SQL, never taken from the caller.
	if rows[0].PublishStatus != memoryRoomUnpublished {
		t.Fatalf("status=%q, want unpublished", rows[0].PublishStatus)
	}

	// A stale client that still thinks the row does not exist (expectedVersion
	// 0) must not silently clobber the row a different admin just created.
	if _, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", PublishStatus: memoryRoomPublished, ExpectedVersion: 0},
	}, audit); !errors.Is(err, errMemoryRoomOverrideConflict) {
		t.Fatalf("stale-zero write error=%v, want conflict", err)
	}

	// No PublishStatus at all: a caller that reached the store without going
	// through the handler's normalize must still produce a legal row, not a
	// blank status the publish_status check constraint would reject.
	rows, err = repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", ExpectedVersion: 1},
	}, audit)
	if err != nil || len(rows) != 1 || rows[0].Version != 2 || rows[0].Hidden {
		t.Fatalf("second write rows=%+v err=%v", rows, err)
	}
	if rows[0].PublishStatus != memoryRoomPublished {
		t.Fatalf("status=%q, want published", rows[0].PublishStatus)
	}

	if _, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", PublishStatus: memoryRoomUnpublished, ExpectedVersion: 1},
	}, audit); !errors.Is(err, errMemoryRoomOverrideConflict) {
		t.Fatalf("stale write error=%v, want conflict", err)
	}

	var updateAudits int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where resource = 'memory_rooms' and record_id = $1 and action = 'update'`, itemID,
	).Scan(&updateAudits); err != nil {
		t.Fatal(err)
	}
	if updateAudits != 2 {
		t.Fatalf("update audits=%d, want 2", updateAudits)
	}
}

func TestMemoryRoomOverridesOneDefaultPerItemIsEnforcedByTheDatabase(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory room override default")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("memory-room-override-default-%d", time.Now().UnixNano())
	audit := memoryRoomOverrideTestAudit(actorID, "room-default@example.com")
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_room_overrides where item_id = $1`, itemID)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs where resource = 'memory_rooms' and record_id = $1`, itemID)
	})

	// The handler-level validator (validateMemoryRoomOverridesWrite) rejects a
	// PUT with two isDefault:true rooms before it ever reaches the repository.
	// Calling the repository directly, bypassing that validation, proves
	// memory_room_overrides_one_default_per_item is a real backstop and not
	// merely trusted to application code.
	_, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", IsDefault: true, ExpectedVersion: 0},
		{RoomID: "problem-lighthouse", IsDefault: true, ExpectedVersion: 0},
	}, audit)
	if err == nil {
		t.Fatal("expected the partial unique index to reject two default rows in one PUT")
	}
	if !strings.Contains(err.Error(), "memory_room_overrides_one_default_per_item") {
		t.Fatalf("error = %v, want the one-default-per-item constraint", err)
	}

	// A well-formed PUT pins "problem" as the default…
	rows, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", IsDefault: true, ExpectedVersion: 0},
	}, audit)
	if err != nil || len(rows) != 1 || !rows[0].IsDefault {
		t.Fatalf("pin default rows=%+v err=%v", rows, err)
	}

	// …and a later PUT that pins a DIFFERENT room as default, without even
	// mentioning "problem", must still clear the old default rather than
	// tripping the constraint.
	rows, err = repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem-lighthouse", IsDefault: true, ExpectedVersion: 0},
	}, audit)
	if err != nil || len(rows) != 2 {
		t.Fatalf("re-pin default rows=%+v err=%v", rows, err)
	}
	defaults := 0
	for _, row := range rows {
		if row.IsDefault {
			defaults++
			if row.RoomID != "problem-lighthouse" {
				t.Fatalf("unexpected default room=%q", row.RoomID)
			}
		}
	}
	if defaults != 1 {
		t.Fatalf("defaults=%d, want exactly 1 across %+v", defaults, rows)
	}
}

func TestMemoryRoomOverridesDeleteForItemRemovesAllRowsAndAudits(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory room override delete")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("memory-room-override-delete-%d", time.Now().UnixNano())
	audit := memoryRoomOverrideTestAudit(actorID, "room-delete@example.com")
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_room_overrides where item_id = $1`, itemID)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs where resource = 'memory_rooms' and record_id = $1`, itemID)
	})

	if _, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", PublishStatus: memoryRoomUnpublished, ExpectedVersion: 0},
		{RoomID: "two-pointers", PublishStatus: memoryRoomPublished, ExpectedVersion: 0},
	}, audit); err != nil {
		t.Fatal(err)
	}

	if err := repo.DeleteMemoryRoomOverrides(
		ctx, itemID, map[string]int64{"problem": 1}, audit,
	); !errors.Is(err, errMemoryRoomOverrideConflict) {
		t.Fatalf("reset missing a row err=%v, want conflict", err)
	}
	if err := repo.DeleteMemoryRoomOverrides(
		ctx, itemID, map[string]int64{"problem": 1, "two-pointers": 1}, audit,
	); err != nil {
		t.Fatal(err)
	}

	rows, err := repo.ListMemoryRoomOverrides(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range rows {
		if row.ItemID == itemID {
			t.Fatalf("row survived reset: %+v", row)
		}
	}

	var resetAudits int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where resource = 'memory_rooms' and record_id = $1 and action = 'reset'`, itemID,
	).Scan(&resetAudits); err != nil {
		t.Fatal(err)
	}
	if resetAudits != 1 {
		t.Fatalf("reset audits=%d, want 1", resetAudits)
	}
}

func TestMemoryRoomPublishStatusTransitionDropsTheDefaultAndAuditsByAction(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory room review desk")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("memory-room-lifecycle-%d", time.Now().UnixNano())
	audit := memoryRoomOverrideTestAudit(actorID, "room-editor@example.com")
	audit.Reason = "second pass on the art"
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_room_overrides where item_id = $1`, itemID)
		_, _ = pool.Exec(ctx, `
delete from platform.audit_logs where resource = 'memory_rooms' and record_id = $1`, itemID)
	})

	// Pin the room as the item's default while it is published…
	rows, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", PublishStatus: memoryRoomPublished, IsDefault: true, ExpectedVersion: 0},
	}, audit)
	if err != nil || len(rows) != 1 || !rows[0].IsDefault {
		t.Fatalf("pin default rows=%+v err=%v", rows, err)
	}

	// …then send it to the review desk. The pin has to go with it: the table's
	// default_is_published check would reject the row otherwise.
	held, err := repo.UpdateMemoryRoomPublishStatus(ctx, itemID, "problem", memoryRoomStatusRequest{
		PublishStatus:   memoryRoomInReview,
		StatusNote:      strPtr("  check the beam reads as a pointer  "),
		Reason:          audit.Reason,
		ExpectedVersion: rows[0].Version,
	}, audit)
	if err != nil {
		t.Fatal(err)
	}
	if held.PublishStatus != memoryRoomInReview || !held.Hidden || held.IsDefault {
		t.Fatalf("held=%+v", held)
	}
	if held.StatusNote == nil || *held.StatusNote != "check the beam reads as a pointer" {
		t.Fatalf("note=%v, want it trimmed", held.StatusNote)
	}
	if held.Version != rows[0].Version+1 {
		t.Fatalf("version=%d, want %d", held.Version, rows[0].Version+1)
	}

	// A stale expectedVersion must not overwrite the review desk's decision.
	if _, err := repo.UpdateMemoryRoomPublishStatus(ctx, itemID, "problem", memoryRoomStatusRequest{
		PublishStatus: memoryRoomPublished, Reason: "ship it", ExpectedVersion: rows[0].Version,
	}, audit); !errors.Is(err, errMemoryRoomOverrideConflict) {
		t.Fatalf("stale transition error=%v, want conflict", err)
	}

	live, err := repo.UpdateMemoryRoomPublishStatus(ctx, itemID, "problem", memoryRoomStatusRequest{
		PublishStatus: memoryRoomPublished, Reason: "beam reads fine", ExpectedVersion: held.Version,
	}, audit)
	if err != nil {
		t.Fatal(err)
	}
	if live.PublishStatus != memoryRoomPublished || live.Hidden {
		t.Fatalf("live=%+v", live)
	}
	// Republishing does not restore a pin the hold gave up — an operator has to
	// choose the cover again deliberately.
	if live.IsDefault {
		t.Fatal("republishing silently restored the default pin")
	}
	if !live.StatusChangedAt.After(held.StatusChangedAt) {
		t.Fatalf("status_changed_at did not move: %v -> %v", held.StatusChangedAt, live.StatusChangedAt)
	}

	// Each transition lands under its own audit action, not a generic update.
	for action, want := range map[string]int{"review": 1, "publish": 1, "update": 1} {
		var got int
		if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where resource = 'memory_rooms' and record_id = $1 and action = $2`, itemID, action,
		).Scan(&got); err != nil {
			t.Fatal(err)
		}
		if got != want {
			t.Fatalf("audits[%s]=%d, want %d", action, got, want)
		}
	}
}

func strPtr(value string) *string { return &value }
