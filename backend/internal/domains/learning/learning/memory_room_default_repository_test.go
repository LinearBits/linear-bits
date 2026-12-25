package learning

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestSetDefaultMemoryRoomKeepsOnePublishedDefaultAndAudits(t *testing.T) {
	pool := memoryRoomTestPool(t)
	ctx := context.Background()
	actorID := memoryRoomTestOwner(t, pool, "Memory room default editor")
	repo := TestRepository(database.NewDB(pool))
	itemID := fmt.Sprintf("memory-room-default-%d", time.Now().UnixNano())
	audit := memoryRoomOverrideTestAudit(actorID, "room-editor@linearbits.com")
	audit.Reason = "Use the clearer painting"
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from learn.memory_room_overrides where item_id = $1`, itemID)
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where resource = 'memory_rooms' and record_id = $1`, itemID)
	})
	_, err := repo.PutMemoryRoomOverrides(ctx, itemID, []memoryRoomOverrideWrite{
		{RoomID: "problem", PublishStatus: memoryRoomPublished, IsDefault: true, ExpectedVersion: 0},
		{RoomID: "problem-clearer", PublishStatus: memoryRoomPublished, ExpectedVersion: 0},
		{RoomID: "problem-draft", PublishStatus: memoryRoomUnpublished, ExpectedVersion: 0},
	}, audit)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := repo.SaveDefaultMemoryRoom(ctx, itemID, "problem-clearer", 1, audit)
	if err != nil {
		t.Fatal(err)
	}
	defaults := 0
	for _, row := range rows {
		if row.IsDefault {
			defaults++
			if row.RoomID != "problem-clearer" || row.PublishStatus != memoryRoomPublished || row.Version != 2 {
				t.Fatalf("default row=%+v", row)
			}
		}
		if row.RoomID == "problem" && (row.IsDefault || row.Version != 2) {
			t.Fatalf("old default row=%+v", row)
		}
	}
	if defaults != 1 {
		t.Fatalf("defaults=%d, rows=%+v", defaults, rows)
	}
	if _, err := repo.SaveDefaultMemoryRoom(ctx, itemID, "problem-clearer", 1, audit); !errors.Is(err, errMemoryRoomOverrideConflict) {
		t.Fatalf("stale target error=%v", err)
	}
	if _, err := repo.SaveDefaultMemoryRoom(ctx, itemID, "problem-draft", 1, audit); !errors.Is(err, errMemoryRoomDefaultUnpublished) {
		t.Fatalf("unpublished target error=%v", err)
	}
	var audits int
	if err := pool.QueryRow(ctx, `select count(*) from platform.audit_logs
where resource = 'memory_rooms' and record_id = $1 and action = 'set_default'`, itemID).Scan(&audits); err != nil {
		t.Fatal(err)
	}
	if audits != 1 {
		t.Fatalf("default audit entries=%d", audits)
	}
}
