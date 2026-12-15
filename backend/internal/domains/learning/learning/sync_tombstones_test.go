package learning

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// tombstoneSyncStore keeps delete records the way the repository does: a
// delete stamps the row's key, and ListSyncTombstones hands them back.
type tombstoneSyncStore struct {
	Store
	tombstones map[string][]syncTombstone
	notes      []NoteDTO
	drafts     []CodeDraftDTO
	reads      []LessonReadDTO
	cards      []ProblemMemoryCardDTO
	deletedAt  time.Time
}

func newTombstoneSyncStore() *tombstoneSyncStore {
	return &tombstoneSyncStore{tombstones: map[string][]syncTombstone{}}
}

func (s *tombstoneSyncStore) bury(collection, itemID, variant string, at time.Time) {
	s.tombstones[collection] = append(s.tombstones[collection], syncTombstone{ItemID: itemID, Variant: variant, DeletedAt: at})
}

func (s *tombstoneSyncStore) ListSyncTombstones(
	_ context.Context, _ string, collection string, itemIDs []string, _ int,
) ([]syncTombstone, error) {
	if itemIDs == nil {
		return s.tombstones[collection], nil
	}
	want := map[string]bool{}
	for _, id := range itemIDs {
		want[id] = true
	}
	var out []syncTombstone
	for _, t := range s.tombstones[collection] {
		if want[t.ItemID] {
			out = append(out, t)
		}
	}
	return out, nil
}

func (s *tombstoneSyncStore) ListNotes(context.Context, string, int) ([]NoteDTO, error) {
	return s.notes, nil
}

func (s *tombstoneSyncStore) UpsertNotes(_ context.Context, _ string, notes []NoteDTO) ([]NoteDTO, error) {
	s.notes = append(s.notes, notes...)
	return notes, nil
}

func (s *tombstoneSyncStore) DeleteNote(_ context.Context, _, itemID, kind string, at time.Time) (bool, error) {
	s.deletedAt = at
	s.bury(tombstoneNotes, itemID, kind, at)
	return true, nil
}

func (s *tombstoneSyncStore) UpsertDrafts(_ context.Context, _ string, drafts []CodeDraftDTO) ([]CodeDraftDTO, error) {
	s.drafts = append(s.drafts, drafts...)
	return drafts, nil
}

func (s *tombstoneSyncStore) PublishedReadingIDs(_ context.Context, ids []string) (map[string]struct{}, error) {
	out := map[string]struct{}{}
	for _, id := range ids {
		out[id] = struct{}{}
	}
	return out, nil
}

func (s *tombstoneSyncStore) UpsertReads(_ context.Context, _ string, reads []LessonReadDTO) ([]LessonReadDTO, error) {
	s.reads = append(s.reads, reads...)
	return reads, nil
}

func (s *tombstoneSyncStore) ListProblemMemoryCards(context.Context, string, int) ([]ProblemMemoryCardDTO, error) {
	return nil, nil
}

func (s *tombstoneSyncStore) UpsertProblemMemoryCards(
	_ context.Context, _ string, cards []ProblemMemoryCardDTO,
) ([]ProblemMemoryCardDTO, error) {
	s.cards = append(s.cards, cards...)
	return cards, nil
}

func tombstoneHandler(store Store) *Handler {
	h := NewHandler(store, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	h.SetMemoryRoomItemGate(openLearningItemGate{})
	h.SetProblemGate(openProblemGate{})
	return h
}

func serveSync(h *Handler, method, path, body string, call func(*Handler, http.ResponseWriter, *http.Request)) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	call(h, rec, httptest.NewRequest(method, path, strings.NewReader(body)))
	return rec
}

// BE-LEARN-001: device B still holds a note device A deleted and pushes its
// whole map. The copy predates the delete, so it must not be written back,
// and the ack must tell B to drop it. An edit made after the delete wins.
func TestPutNotesIgnoresCopiesOlderThanTheirDelete(t *testing.T) {
	store := newTombstoneSyncStore()
	deletedAt := time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC)
	store.bury(tombstoneNotes, "two-sum", "note", deletedAt)
	h := tombstoneHandler(store)

	rec := serveSync(h, http.MethodPut, "/api/notes", `{"notes":[
		{"itemId":"two-sum","kind":"note","body":"stale","updatedAt":"2026-11-01T11:00:00Z"},
		{"itemId":"two-sum","kind":"edge_cases","body":"{\"a\":true}","updatedAt":"2026-11-01T11:00:00Z"},
		{"itemId":"valid-anagram","kind":"note","body":"kept","updatedAt":"2026-11-01T11:00:00Z"}
	]}`, (*Handler).handlePutNotes)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		Notes      []NoteDTO          `json:"notes"`
		Tombstones []NoteTombstoneDTO `json:"tombstones"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	for _, note := range store.notes {
		if note.ItemID == "two-sum" && note.Kind == "note" {
			t.Fatalf("deleted note was written back: %+v", store.notes)
		}
	}
	if len(store.notes) != 2 {
		t.Fatalf("unrelated rows must still be written: %+v", store.notes)
	}
	if len(body.Tombstones) != 1 || body.Tombstones[0].ItemID != "two-sum" ||
		body.Tombstones[0].Kind != "note" || !body.Tombstones[0].DeletedAt.Equal(deletedAt) {
		t.Fatalf("ack must name the superseded note: %s", rec.Body.String())
	}

	// Rewritten after the delete: a genuine new note.
	store.notes = nil
	rec = serveSync(h, http.MethodPut, "/api/notes",
		`{"notes":[{"itemId":"two-sum","kind":"note","body":"new","updatedAt":"2026-11-01T12:00:01Z"}]}`,
		(*Handler).handlePutNotes)
	if rec.Code != http.StatusOK || len(store.notes) != 1 || store.notes[0].Body != "new" {
		t.Fatalf("an edit after the delete must be stored: status=%d stored=%+v", rec.Code, store.notes)
	}
}

func TestGetNotesCarriesTombstones(t *testing.T) {
	store := newTombstoneSyncStore()
	store.bury(tombstoneNotes, "two-sum", "note", time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC))
	rec := serveSync(tombstoneHandler(store), http.MethodGet, "/api/notes", "", (*Handler).handleGetNotes)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"tombstones":[{"itemId":"two-sum","kind":"note"`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// The delete is stamped with the deleting device's clock so it orders against
// that device's own edit stamps; a future or malformed value falls back to now.
func TestDeleteNoteRecordsTheDeviceDeleteTime(t *testing.T) {
	store := newTombstoneSyncStore()
	h := tombstoneHandler(store)
	mux := http.NewServeMux()
	mux.HandleFunc("DELETE /api/notes/{itemId}", h.handleDeleteNote)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/notes/two-sum?at=2026-11-01T10:00:00Z", nil))
	if rec.Code != http.StatusOK || !store.deletedAt.Equal(time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)) {
		t.Fatalf("status=%d deletedAt=%s", rec.Code, store.deletedAt)
	}
	before := time.Now().UTC()
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/notes/two-sum?at=2999-01-01T00:00:00Z", nil))
	if rec.Code != http.StatusOK || store.deletedAt.Before(before) || store.deletedAt.After(time.Now().UTC()) {
		t.Fatalf("future delete time must fall back to now: %s", store.deletedAt)
	}
}

func TestPutDraftsIgnoresCopiesOlderThanTheirDelete(t *testing.T) {
	store := newTombstoneSyncStore()
	store.bury(tombstoneDrafts, "two-sum", "go", time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC))
	rec := serveSync(tombstoneHandler(store), http.MethodPut, "/api/drafts", `{"drafts":[
		{"itemId":"two-sum","language":"go","code":"stale","updatedAt":"2026-11-01T11:00:00Z"},
		{"itemId":"two-sum","language":"python","code":"kept","updatedAt":"2026-11-01T11:00:00Z"}
	]}`, (*Handler).handlePutDrafts)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.drafts) != 1 || store.drafts[0].Language != "python" {
		t.Fatalf("deleted draft was written back: %+v", store.drafts)
	}
	if !strings.Contains(rec.Body.String(), `"tombstones":[{"itemId":"two-sum","language":"go"`) {
		t.Fatalf("ack must name the superseded draft: %s", rec.Body.String())
	}
}

// Reads are stored with the server's clock, so the delete is compared with
// the read time the device reports.
func TestPutReadsIgnoresReadsFromBeforeMarkedUnread(t *testing.T) {
	store := newTombstoneSyncStore()
	store.bury(tombstoneReads, "lesson-a", "", time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC))
	rec := serveSync(tombstoneHandler(store), http.MethodPut, "/api/reads", `{"reads":[
		{"itemId":"lesson-a","readAt":"2026-11-01T11:00:00Z"},
		{"itemId":"lesson-b","readAt":"2026-11-01T11:00:00Z"}
	]}`, (*Handler).handlePutReads)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.reads) != 1 || store.reads[0].ItemID != "lesson-b" {
		t.Fatalf("unread lesson was marked read again: %+v", store.reads)
	}
	if !strings.Contains(rec.Body.String(), `"tombstones":[{"itemId":"lesson-a"`) {
		t.Fatalf("ack must name the superseded read: %s", rec.Body.String())
	}
}

// FE-PERSIST-013 server half: a cleared memory cue pushed back by a device
// that still held it is dropped section by section.
func TestPutProblemMemoryCardsDropsClearedSections(t *testing.T) {
	store := newTombstoneSyncStore()
	store.bury(tombstoneMemoryCards, "two-sum", "personal", time.Date(2026, 11, 1, 12, 0, 0, 0, time.UTC))
	h := tombstoneHandler(store)
	mux := http.NewServeMux()
	mux.HandleFunc("PUT /api/problem-memory-cards", h.handlePutProblemMemoryCards)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/problem-memory-cards", strings.NewReader(`{"cards":[
		{"problemId":"two-sum","personal":{"title":"Cue","body":"stale cue","updatedAt":"2026-11-01T11:00:00Z"}},
		{"problemId":"valid-anagram","personal":{"title":"Cue","body":"kept","updatedAt":"2026-11-01T11:00:00Z"}}
	]}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.cards) != 1 || store.cards[0].ProblemID != "valid-anagram" {
		t.Fatalf("cleared cue was written back: %+v", store.cards)
	}
	if !strings.Contains(rec.Body.String(), `"tombstones":[{"problemId":"two-sum","section":"personal"`) {
		t.Fatalf("ack must name the cleared section: %s", rec.Body.String())
	}
}

type failingCheckedItemGate struct{ openLearningItemGate }

func (failingCheckedItemGate) ItemsLockedForProfileIDsChecked(
	context.Context, *identitykit.Profile, []string,
) (map[string]bool, error) {
	return nil, errors.New("catalog read failed")
}

type partlyLockedItemGate struct{ openLearningItemGate }

func (partlyLockedItemGate) ItemsLockedForProfileIDsChecked(
	_ context.Context, _ *identitykit.Profile, ids []string,
) (map[string]bool, error) {
	out := make(map[string]bool, len(ids))
	for _, id := range ids {
		out[id] = id == "locked-item"
	}
	return out, nil
}

// BE-LEARN-002: a catalog outage dropped every note as "locked" and still
// answered 200; the client could not tell it from a save.
func TestPutNotesAnswers503WhenTheCatalogGateFails(t *testing.T) {
	store := newTombstoneSyncStore()
	h := tombstoneHandler(store)
	h.SetMemoryRoomItemGate(failingCheckedItemGate{})
	rec := serveSync(h, http.MethodPut, "/api/notes",
		`{"notes":[{"itemId":"two-sum","kind":"note","body":"x","updatedAt":"2026-11-01T11:00:00Z"}]}`,
		(*Handler).handlePutNotes)
	if rec.Code != http.StatusServiceUnavailable || len(store.notes) != 0 {
		t.Fatalf("status=%d stored=%+v", rec.Code, store.notes)
	}
}

func TestPutNotesReportsLockedRows(t *testing.T) {
	store := newTombstoneSyncStore()
	h := tombstoneHandler(store)
	h.SetMemoryRoomItemGate(partlyLockedItemGate{})
	rec := serveSync(h, http.MethodPut, "/api/notes", `{"notes":[
		{"itemId":"two-sum","kind":"note","body":"x","updatedAt":"2026-11-01T11:00:00Z"},
		{"itemId":"locked-item","kind":"note","body":"y","updatedAt":"2026-11-01T11:00:00Z"}
	]}`, (*Handler).handlePutNotes)
	if rec.Code != http.StatusOK || len(store.notes) != 1 {
		t.Fatalf("status=%d stored=%+v", rec.Code, store.notes)
	}
	if !strings.Contains(rec.Body.String(), `"rejected":[{"itemId":"locked-item","variant":"note","reason":"locked"}]`) {
		t.Fatalf("locked row must be reported: %s", rec.Body.String())
	}
}

// BE-LEARN-003: one malformed row is skipped and reported; the rest land.
func TestLearnerStateBatchesSkipOneBadRow(t *testing.T) {
	store := newTombstoneSyncStore()
	h := tombstoneHandler(store)
	rec := serveSync(h, http.MethodPut, "/api/notes", `{"notes":[
		{"itemId":"two-sum","kind":"typo","body":"x"},
		{"itemId":"valid-anagram","kind":"note","body":"kept","updatedAt":"2026-11-01T11:00:00Z"}
	]}`, (*Handler).handlePutNotes)
	if rec.Code != http.StatusOK || len(store.notes) != 1 || store.notes[0].ItemID != "valid-anagram" {
		t.Fatalf("status=%d stored=%+v body=%s", rec.Code, store.notes, rec.Body.String())
	}
	if !strings.Contains(rec.Body.String(), `"reason":"invalid note kind"`) {
		t.Fatalf("bad row must be reported: %s", rec.Body.String())
	}

	activity := &legacyBoundaryStore{}
	ah := NewHandler(activity, httpBoundaryAuth{profile: &identitykit.Profile{ID: "learner-1"}})
	rec = serveSync(ah, http.MethodPut, "/api/activity",
		`{"days":[{"date":"2999-01-01","count":1},{"date":"2026-02-28","count":2}]}`,
		(*Handler).handlePutActivity)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"reason":"activity date cannot be in the future"`) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

// clearRecord is one ClearProblemMemoryCardSection call.
type clearRecord struct {
	problemID, section string
	deletedAt          time.Time
}

type memoryCardClearStore struct {
	*tombstoneSyncStore
	cleared []clearRecord
}

func (s *memoryCardClearStore) ClearProblemMemoryCardSection(
	_ context.Context, _, problemID, section string, deletedAt time.Time,
) error {
	s.cleared = append(s.cleared, clearRecord{problemID, section, deletedAt})
	return nil
}

// FE-PERSIST-013 delete half: DELETE /api/problem-memory-cards/{problemId}
// clears one section under the canonical problem id, stamped with the
// deleting device's clock, and refuses anything but personal or scene.
func TestClearProblemMemoryCardSectionRecordsTheCanonicalSection(t *testing.T) {
	store := &memoryCardClearStore{tombstoneSyncStore: newTombstoneSyncStore()}
	h := tombstoneHandler(store)
	mux := http.NewServeMux()
	mux.HandleFunc("DELETE /api/problem-memory-cards/{problemId}", h.handleClearProblemMemoryCardSection)
	serve := func(target string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, target, nil))
		return rec
	}

	for _, target := range []string{
		"/api/problem-memory-cards/two-sum",
		"/api/problem-memory-cards/two-sum?section=both",
	} {
		if rec := serve(target); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s: status=%d, want 400", target, rec.Code)
		}
	}
	if len(store.cleared) != 0 {
		t.Fatalf("a refused clear reached the store: %+v", store.cleared)
	}

	rec := serve("/api/problem-memory-cards/prep-arrays-max-sum-of-subarray-size-k?section=scene&at=2026-11-01T10:00:00Z")
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	want := clearRecord{"max-subarray-sum-k", "scene", time.Date(2026, 11, 1, 10, 0, 0, 0, time.UTC)}
	if len(store.cleared) != 1 || store.cleared[0].problemID != want.problemID ||
		store.cleared[0].section != want.section || !store.cleared[0].deletedAt.Equal(want.deletedAt) {
		t.Fatalf("cleared=%+v, want %+v", store.cleared, want)
	}

	before := time.Now().UTC()
	if rec := serve("/api/problem-memory-cards/two-sum?section=personal&at=2999-01-01T00:00:00Z"); rec.Code != http.StatusOK {
		t.Fatalf("status=%d", rec.Code)
	}
	if got := store.cleared[len(store.cleared)-1]; got.section != "personal" || got.deletedAt.Before(before) || got.deletedAt.After(time.Now().UTC()) {
		t.Fatalf("future clear time must fall back to now: %+v", got)
	}
}
