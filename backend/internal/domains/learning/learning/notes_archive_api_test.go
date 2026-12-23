package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type noteArchiveCaptureStore struct {
	learnerReadStore
	calls    int
	archived bool
	found    bool
}

func (s *noteArchiveCaptureStore) UpdateNoteArchived(
	_ context.Context, ownerID, itemID, kind string, archived bool,
) (*time.Time, bool, error) {
	s.calls++
	s.seenOwner, s.seenItemID, s.seenKind, s.archived = ownerID, itemID, kind, archived
	if !s.found || !archived {
		return nil, s.found, nil
	}
	at := time.Date(2026, 11, 2, 10, 0, 0, 0, time.UTC)
	return &at, true, nil
}

func postNoteArchive(t *testing.T, mux http.Handler, target string) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, target, nil))
	body := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	return rec, body
}

// Archive and restore flip one owner-scoped note, keyed by item and kind, and
// answer with the stamp the client keeps in its sync blob.
func TestNoteArchiveAndRestoreAreOwnerScopedPerKind(t *testing.T) {
	store := &noteArchiveCaptureStore{found: true}
	mux := newLearnerReadMux(store)

	rec, body := postNoteArchive(t, mux, "/api/notes/two-sum/archive")
	if rec.Code != http.StatusOK || body["archivedAt"] != "2026-11-02T10:00:00Z" || body["kind"] != "note" {
		t.Fatalf("archive status=%d body=%v", rec.Code, body)
	}
	if store.seenOwner != "learner-read" || store.seenItemID != "two-sum" || store.seenKind != "note" || !store.archived {
		t.Fatalf("archive not scoped: %+v", store)
	}

	rec, body = postNoteArchive(t, mux, "/api/notes/two-sum/restore?kind=edge_cases")
	if v, ok := body["archivedAt"]; rec.Code != http.StatusOK || !ok || v != nil {
		t.Fatalf("restore status=%d body=%v", rec.Code, body)
	}
	if store.seenKind != "edge_cases" || store.archived {
		t.Fatalf("restore kind=%q archived=%v", store.seenKind, store.archived)
	}

	if rec, _ := postNoteArchive(t, mux, "/api/notes/two-sum/archive?kind=scratch"); rec.Code != http.StatusBadRequest {
		t.Fatalf("unknown kind status=%d want 400", rec.Code)
	}
	store.found = false
	if rec, _ := postNoteArchive(t, mux, "/api/notes/missing/archive"); rec.Code != http.StatusNotFound {
		t.Fatalf("missing note status=%d want 404", rec.Code)
	}
}

// The scratch pad note is not a library row; archiving it would hide nothing
// the learner can see and strand a flag nobody can clear.
func TestScratchPadNoteCannotBeArchived(t *testing.T) {
	store := &noteArchiveCaptureStore{found: true}
	mux := newLearnerReadMux(store)
	for _, verb := range []string{"archive", "restore"} {
		if rec, _ := postNoteArchive(t, mux, "/api/notes/"+scratchPadItemID+"/"+verb); rec.Code != http.StatusBadRequest {
			t.Fatalf("%s scratch status=%d want 400", verb, rec.Code)
		}
	}
	if store.calls != 0 {
		t.Fatalf("scratch archive reached the store %d times", store.calls)
	}
}

func TestNoteArchiveReports501WithoutAnArchiveStore(t *testing.T) {
	mux := newLearnerReadMux(&learnerReadStore{})
	if rec, _ := postNoteArchive(t, mux, "/api/notes/two-sum/archive"); rec.Code != http.StatusNotImplemented {
		t.Fatalf("status=%d want 501", rec.Code)
	}
}

func TestNoteListCarriesArchivedAtOnlyWhenArchived(t *testing.T) {
	stamp := time.Date(2026, 3, 1, 12, 0, 0, 0, time.UTC)
	store := &learnerReadStore{notes: []NoteDTO{
		{ItemID: "two-sum", Kind: "note", Body: "kept", UpdatedAt: stamp, ArchivedAt: &stamp},
		{ItemID: "three-sum", Kind: "note", Body: "working", UpdatedAt: stamp},
	}}
	rec := getLearnerRead(t, newLearnerReadMux(store), "/api/notes")
	var body struct {
		Notes []map[string]any `json:"notes"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || len(body.Notes) != 2 {
		t.Fatalf("decode: %v %s", err, rec.Body.String())
	}
	if body.Notes[0]["archivedAt"] != "2026-03-01T12:00:00Z" {
		t.Fatalf("archived note row = %v", body.Notes[0])
	}
	if _, ok := body.Notes[1]["archivedAt"]; ok {
		t.Fatalf("working note row carries archivedAt: %v", body.Notes[1])
	}
}

// The whole-collection PUT is a body sync; a client that echoes (or forges) an
// archive stamp must not reach the upsert with it.
func TestPutNotesNeverCarriesArchiveState(t *testing.T) {
	store := &itemAccessCaptureStore{}
	putLearnerState(t, itemAccessHandler(store), "/api/notes",
		`{"notes":[{"itemId":"free-item","body":"ok","archivedAt":"2026-01-01T00:00:00Z"}]}`)
	if len(store.notes) != 1 || store.notes[0].ArchivedAt != nil {
		t.Fatalf("upsert saw %+v", store.notes)
	}
	if strings.Contains(string(mustJSON(t, store.notes[0])), "archivedAt") {
		t.Fatal("an unarchived note serialized an archivedAt key")
	}
}

func mustJSON(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return b
}
