package learning

import (
	"context"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

// staleMarksStore answers the handler-level List* with what the account held
// before a concurrent delta landed, while Replace* sees the current set — the
// window between a pre-read outside the transaction and the write.
type staleMarksStore struct {
	*setDeltaTestStore
	staleBookmarks []string
	staleTags      []ProblemTagDTO
}

func (s *staleMarksStore) ListBookmarks(context.Context, string, int) ([]string, error) {
	return append([]string(nil), s.staleBookmarks...), nil
}

func (s *staleMarksStore) ListProblemTags(context.Context, string, int) ([]ProblemTagDTO, error) {
	return append([]ProblemTagDTO(nil), s.staleTags...), nil
}

func (s *staleMarksStore) ReplaceProblemTags(
	_ context.Context, ownerID string, build func([]ProblemTagDTO) ([]ProblemTagDTO, error),
) ([]ProblemTagDTO, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	existing := make([]ProblemTagDTO, 0, len(s.tags[ownerID]))
	for id, tags := range s.tags[ownerID] {
		existing = append(existing, ProblemTagDTO{ItemID: id, Tags: tags})
	}
	items, err := build(existing)
	if err != nil {
		return nil, err
	}
	s.writes++
	s.tags[ownerID] = map[string][]string{}
	for _, item := range items {
		s.tags[ownerID][item.ItemID] = item.Tags
	}
	return items, nil
}

// A delta saved a mark on an item that is now locked after the full-set tag
// PUT began. The PUT keeps stored locked rows, so it must judge the set it is
// replacing, not a list it read before taking the lock.
func TestFullSetTagPutKeepsLockedRowsStoredMidRequest(t *testing.T) {
	store := &staleMarksStore{setDeltaTestStore: newSetDeltaTestStore()}
	store.tags["owner"] = map[string][]string{"pro-only": {"revisit"}}
	h := setDeltaHandler(store, "owner", "pro-only")

	rec := httptest.NewRecorder()
	h.handlePutProblemTags(rec, httptest.NewRequest(http.MethodPut, "/api/problem-tags",
		strings.NewReader(`{"items":[{"itemId":"two-sum","tags":["hash"]}]}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("tags status=%d body=%s", rec.Code, rec.Body.String())
	}
	want := map[string][]string{"pro-only": {"revisit"}, "two-sum": {"hash"}}
	if got := store.tags["owner"]; !reflect.DeepEqual(got, want) {
		t.Fatalf("stored tags=%v want %v", got, want)
	}
}

// The full-list bookmark PUT replaced every device's bookmarks with one
// device's list. It is retired: 410 and nothing written.
func TestFullListBookmarkPutIsGone(t *testing.T) {
	store := &staleMarksStore{setDeltaTestStore: newSetDeltaTestStore()}
	store.bookmarks["owner"] = []string{"saved-elsewhere"}
	h := setDeltaHandler(store, "owner")

	rec := httptest.NewRecorder()
	h.handlePutBookmarksRetired(rec, httptest.NewRequest(http.MethodPut, "/api/bookmarks",
		strings.NewReader(`{"itemIds":["two-sum"]}`)))
	if rec.Code != http.StatusGone {
		t.Fatalf("status=%d body=%s, want 410", rec.Code, rec.Body.String())
	}
	if store.writes != 0 || !reflect.DeepEqual(store.bookmarks["owner"], []string{"saved-elsewhere"}) {
		t.Fatalf("retired PUT wrote: writes=%d bookmarks=%v", store.writes, store.bookmarks["owner"])
	}
}
