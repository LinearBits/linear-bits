package learning

import (
	"context"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning/sqlcgen"
)

// Collections in public.learning_sync_tombstones (migration 354).
const (
	tombstoneNotes       = "note"
	tombstoneDrafts      = "draft"
	tombstoneReads       = "read"
	tombstoneMemoryCards = "memory_card"
)

// syncTombstone records that one row of a whole-collection sync was deleted.
// A device's upsert stamped at or before DeletedAt is the deleted row coming
// back, not a new edit. Variant is the note kind, draft language, or
// memory-card section ("" for reads).
type syncTombstone struct {
	ItemID    string
	Variant   string
	DeletedAt time.Time
}

// syncTombstoneStore is implemented by Repository. Stores without it keep the
// old upsert-only behaviour: nothing is filtered and pulls carry no tombstones.
type syncTombstoneStore interface {
	ListSyncTombstones(ctx context.Context, ownerID, collection string, itemIDs []string, limit int) ([]syncTombstone, error)
}

// ListSyncTombstones returns the owner's newest delete records for one
// collection. A nil itemIDs lists every item; otherwise only those items.
func (r *Repository) ListSyncTombstones(
	ctx context.Context, ownerID, collection string, itemIDs []string, limit int,
) ([]syncTombstone, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	rows, err := r.queries().ListSyncTombstones(ctx, sqlcgen.ListSyncTombstonesParams{
		ProfileID:   uid,
		Collection:  collection,
		FilterItems: itemIDs != nil,
		ItemIds:     itemIDs,
		Lim:         boundedRepositoryLimit(limit, maxReadsPush),
	})
	if err != nil {
		return nil, err
	}
	out := make([]syncTombstone, len(rows))
	for i, row := range rows {
		out[i] = syncTombstone{ItemID: row.ItemID, Variant: row.Variant, DeletedAt: utc(row.DeletedAt)}
	}
	return out, nil
}

type tombstoneKey struct{ itemID, variant string }

// syncRowTombstoneStore looks delete records up by exact (item, variant) row,
// so a write of N rows gets at most N records back and none is capped out.
type syncRowTombstoneStore interface {
	ListSyncTombstonesForRows(ctx context.Context, ownerID, collection string, rows []tombstoneKey) ([]syncTombstone, error)
}

// ListSyncTombstonesForRows returns the owner's delete records for exactly
// these rows of one collection.
func (r *Repository) ListSyncTombstonesForRows(
	ctx context.Context, ownerID, collection string, keys []tombstoneKey,
) ([]syncTombstone, error) {
	uid, err := database.ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	itemIDs := make([]string, len(keys))
	variants := make([]string, len(keys))
	for i, k := range keys {
		itemIDs[i], variants[i] = k.itemID, k.variant
	}
	rows, err := r.q.ListSyncTombstonesForRows(ctx, sqlcgen.ListSyncTombstonesForRowsParams{
		ProfileID:  uid,
		Collection: collection,
		ItemIds:    itemIDs,
		Variants:   variants,
	})
	if err != nil {
		return nil, err
	}
	out := make([]syncTombstone, len(rows))
	for i, row := range rows {
		out[i] = syncTombstone{ItemID: row.ItemID, Variant: row.Variant, DeletedAt: utc(row.DeletedAt)}
	}
	return out, nil
}

// rowTombstones loads the delete records for the rows a sync write is about to
// upsert. Stores without the exact-row lookup fall back to an item filter.
func (h *Handler) rowTombstones(
	ctx context.Context, ownerID, collection string, keys []tombstoneKey,
) (syncTombstoneIndex, error) {
	if len(keys) == 0 {
		return syncTombstoneIndex{}, nil
	}
	var (
		list []syncTombstone
		err  error
	)
	if store, ok := h.repo.(syncRowTombstoneStore); ok {
		list, err = store.ListSyncTombstonesForRows(ctx, ownerID, collection, keys)
	} else {
		itemIDs := make([]string, len(keys))
		for i, k := range keys {
			itemIDs[i] = k.itemID
		}
		list, err = h.syncTombstones(ctx, ownerID, collection, itemIDs, len(keys))
	}
	if err != nil {
		return nil, err
	}
	return indexSyncTombstones(list), nil
}

// syncTombstoneIndex maps each deleted row to its delete time.
type syncTombstoneIndex map[tombstoneKey]time.Time

// supersedes reports whether a delete recorded for the row is at least as
// new as stamp. A zero stamp is stored as "now", so nothing supersedes it.
func (idx syncTombstoneIndex) supersedes(itemID, variant string, stamp time.Time) (time.Time, bool) {
	deletedAt, ok := idx[tombstoneKey{itemID, variant}]
	if !ok || stamp.IsZero() || stamp.After(deletedAt) {
		return time.Time{}, false
	}
	return deletedAt, true
}

// syncTombstones loads the owner's delete records for one collection (nil
// itemIDs = the newest `limit` of them). Stores without tombstone support
// answer none.
func (h *Handler) syncTombstones(
	ctx context.Context, ownerID, collection string, itemIDs []string, limit int,
) ([]syncTombstone, error) {
	return storedSyncTombstones(ctx, h.repo, ownerID, collection, itemIDs, limit)
}

func storedSyncTombstones(
	ctx context.Context, repo Store, ownerID, collection string, itemIDs []string, limit int,
) ([]syncTombstone, error) {
	store, ok := repo.(syncTombstoneStore)
	if !ok || (itemIDs != nil && len(itemIDs) == 0) {
		return nil, nil
	}
	return store.ListSyncTombstones(ctx, ownerID, collection, itemIDs, limit)
}

func indexSyncTombstones(list []syncTombstone) syncTombstoneIndex {
	idx := make(syncTombstoneIndex, len(list))
	for _, t := range list {
		idx[tombstoneKey{t.ItemID, t.Variant}] = t.DeletedAt
	}
	return idx
}

// NoteTombstoneDTO tells a device to drop its copy of a deleted note unless
// it was edited after DeletedAt.
type NoteTombstoneDTO struct {
	ItemID    string    `json:"itemId"`
	Kind      string    `json:"kind"`
	DeletedAt time.Time `json:"deletedAt"`
}

// CodeDraftTombstoneDTO is NoteTombstoneDTO for code drafts.
type CodeDraftTombstoneDTO struct {
	ItemID    string    `json:"itemId"`
	Language  string    `json:"language"`
	DeletedAt time.Time `json:"deletedAt"`
}

// LessonReadTombstoneDTO is NoteTombstoneDTO for lesson reads.
type LessonReadTombstoneDTO struct {
	ItemID    string    `json:"itemId"`
	DeletedAt time.Time `json:"deletedAt"`
}

// MemoryCardTombstoneDTO is NoteTombstoneDTO for one memory-card section.
type MemoryCardTombstoneDTO struct {
	ProblemID string    `json:"problemId"`
	Section   string    `json:"section"`
	DeletedAt time.Time `json:"deletedAt"`
}

func noteTombstoneDTOs(list []syncTombstone) []NoteTombstoneDTO {
	out := make([]NoteTombstoneDTO, len(list))
	for i, t := range list {
		out[i] = NoteTombstoneDTO{ItemID: t.ItemID, Kind: t.Variant, DeletedAt: t.DeletedAt}
	}
	return out
}

func draftTombstoneDTOs(list []syncTombstone) []CodeDraftTombstoneDTO {
	out := make([]CodeDraftTombstoneDTO, len(list))
	for i, t := range list {
		out[i] = CodeDraftTombstoneDTO{ItemID: t.ItemID, Language: t.Variant, DeletedAt: t.DeletedAt}
	}
	return out
}

func readTombstoneDTOs(list []syncTombstone) []LessonReadTombstoneDTO {
	out := make([]LessonReadTombstoneDTO, len(list))
	for i, t := range list {
		out[i] = LessonReadTombstoneDTO{ItemID: t.ItemID, DeletedAt: t.DeletedAt}
	}
	return out
}

func memoryCardTombstoneDTOs(list []syncTombstone) []MemoryCardTombstoneDTO {
	out := make([]MemoryCardTombstoneDTO, len(list))
	for i, t := range list {
		out[i] = MemoryCardTombstoneDTO{ProblemID: t.ItemID, Section: t.Variant, DeletedAt: t.DeletedAt}
	}
	return out
}

// deleteStamp is when the learner deleted the row, by the device's clock
// (`?at=`) so it orders against that device's own edit stamps, which are what
// last-write-wins compares. Missing, malformed or future values fall back to
// the server's now.
func deleteStamp(r *http.Request, now time.Time) time.Time {
	raw := strings.TrimSpace(r.URL.Query().Get("at"))
	if raw == "" {
		return now
	}
	at, err := time.Parse(time.RFC3339Nano, raw)
	if err != nil || at.After(now) {
		return now
	}
	return at.UTC()
}

// rejectedRow names a row a sync write left out, and why. Clients keep these
// on the device instead of reading the 200 as "stored".
type rejectedRow struct {
	ItemID  string `json:"itemId"`
	Variant string `json:"variant,omitempty"`
	Reason  string `json:"reason"`
}

// cleanLearningID is requiredLearningID for one row of a batch: it reports
// the problem instead of failing the request.
func cleanLearningID(raw string) (string, bool) {
	id := strings.TrimSpace(raw)
	return id, id != "" && len(id) <= maxLearningID && !strings.ContainsRune(id, 0) && utf8.ValidString(id)
}
