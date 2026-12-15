package learning

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"testing"
	"time"
)

// cappedTombstoneStore answers the item-filtered lookup like the SQL does:
// newest first, cut at limit. The exact-row lookup has no cap.
type cappedTombstoneStore struct {
	*tombstoneSyncStore
}

func (s cappedTombstoneStore) ListSyncTombstones(
	ctx context.Context, owner, collection string, itemIDs []string, limit int,
) ([]syncTombstone, error) {
	list, _ := s.tombstoneSyncStore.ListSyncTombstones(ctx, owner, collection, itemIDs, limit)
	list = append([]syncTombstone(nil), list...)
	sort.SliceStable(list, func(i, j int) bool { return list[i].DeletedAt.After(list[j].DeletedAt) })
	if limit > 0 && len(list) > limit {
		list = list[:limit]
	}
	return list, nil
}

func (s cappedTombstoneStore) ListSyncTombstonesForRows(
	_ context.Context, _, collection string, keys []tombstoneKey,
) ([]syncTombstone, error) {
	want := map[tombstoneKey]bool{}
	for _, k := range keys {
		want[k] = true
	}
	var out []syncTombstone
	for _, t := range s.tombstones[collection] {
		if want[tombstoneKey{t.ItemID, t.Variant}] {
			out = append(out, t)
		}
	}
	return out, nil
}

// A learner with more delete records on an item than the push cap (newer
// deletes in other languages) still has the pushed row's own delete found.
func TestPutDraftsFindsTheRowsDeleteBeyondThePushCap(t *testing.T) {
	inner := newTombstoneSyncStore()
	inner.bury(tombstoneDrafts, "two-sum", "go", time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC))
	newer := time.Date(2026, 11, 2, 0, 0, 0, 0, time.UTC)
	for i := 0; i < maxDraftsPush+10; i++ {
		inner.bury(tombstoneDrafts, "two-sum", fmt.Sprintf("lang-%d", i), newer)
	}
	store := cappedTombstoneStore{inner}
	rec := serveSync(tombstoneHandler(store), http.MethodPut, "/api/drafts", `{"drafts":[
		{"itemId":"two-sum","language":"go","code":"stale","updatedAt":"2026-11-01T11:00:00Z"}
	]}`, (*Handler).handlePutDrafts)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(inner.drafts) != 0 {
		t.Fatalf("deleted draft came back: %+v", inner.drafts)
	}
	if !strings.Contains(rec.Body.String(), `"tombstones":[{"itemId":"two-sum","language":"go"`) {
		t.Fatalf("ack must name the superseded draft: %s", rec.Body.String())
	}
}
