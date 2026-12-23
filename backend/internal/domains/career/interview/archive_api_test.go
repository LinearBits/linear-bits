package interview

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// archiveStore keeps boards in memory with an owner and an archived_at, the way
// interview_sessions does after migration 353. Any Store method it does not
// implement nil-panics through the embedded interface, so archive reaching an
// end, update or delete is a loud failure.
type archiveStore struct {
	Store
	owner        string
	rows         []InterviewSummary
	gotArchived  []bool
	archiveCalls int
}

func (s *archiveStore) ListInterviewSessions(
	_ context.Context, ownerID string, archived bool, limit, offset int,
) ([]InterviewSummary, int, error) {
	s.gotArchived = append(s.gotArchived, archived)
	var side []InterviewSummary
	for _, row := range s.rows {
		if ownerID == s.owner && (row.ArchivedAt != nil) == archived {
			side = append(side, row)
		}
	}
	if limit <= 0 || offset >= len(side) {
		return []InterviewSummary{}, len(side), nil
	}
	end := min(offset+limit, len(side))
	return side[offset:end], len(side), nil
}

func (s *archiveStore) CountArchivedInterviewSessions(_ context.Context, ownerID string) (int, error) {
	n := 0
	for _, row := range s.rows {
		if ownerID == s.owner && row.ArchivedAt != nil {
			n++
		}
	}
	return n, nil
}

func (s *archiveStore) UpdateInterviewSessionArchived(
	_ context.Context, id, ownerID string, archived bool,
) (*time.Time, bool, error) {
	s.archiveCalls++
	if ownerID != s.owner {
		return nil, false, nil
	}
	for i := range s.rows {
		if s.rows[i].ID != id {
			continue
		}
		if !archived {
			s.rows[i].ArchivedAt = nil
			return nil, true, nil
		}
		if s.rows[i].ArchivedAt == nil {
			at := time.Date(2026, 11, 2, 12, 0, 0, 0, time.UTC)
			s.rows[i].ArchivedAt = &at
		}
		return s.rows[i].ArchivedAt, true, nil
	}
	return nil, false, nil
}

func newArchiveStore() *archiveStore {
	return &archiveStore{owner: "owner", rows: []InterviewSummary{
		{ID: "live", Title: "Live loop", Status: "active"},
		{ID: "draft", Title: "Draft", Status: "draft"},
		{ID: "done", Title: "Done", Status: "ended"},
	}}
}

func archiveRequest(h *Handler, action, id string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/interviews/"+id+"/"+action, nil))
	return rec
}

func TestArchiveHidesBoardFromWorkingListWithoutEndingIt(t *testing.T) {
	store := newArchiveStore()
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})

	rec := archiveRequest(h, "archive", "live")
	if rec.Code != http.StatusOK {
		t.Fatalf("archive status = %d body = %s", rec.Code, rec.Body.String())
	}
	var body struct {
		ID         string     `json:"id"`
		Archived   bool       `json:"archived"`
		ArchivedAt *time.Time `json:"archivedAt"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.ID != "live" || !body.Archived || body.ArchivedAt == nil {
		t.Fatalf("archive response = %+v", body)
	}
	if store.rows[0].Status != "active" {
		t.Fatalf("archive changed status to %q; the board quota counts status", store.rows[0].Status)
	}

	store.gotArchived = nil
	working, _ := getInterviews(h, "?limit=50")
	if len(store.gotArchived) == 0 || store.gotArchived[0] {
		t.Fatalf("default list asked the store for archived = %v, want false first", store.gotArchived)
	}
	if total, _ := working["total"].(float64); int(total) != 2 {
		t.Fatalf("working list total = %v, want 2 once one board is archived", working["total"])
	}
	if n, _ := working["archivedCount"].(float64); int(n) != 1 {
		t.Fatalf("archivedCount = %v, want 1", working["archivedCount"])
	}
	for _, item := range working["items"].([]any) {
		if item.(map[string]any)["id"] == "live" {
			t.Fatal("archived board still in the working list")
		}
	}

	store.gotArchived = nil
	archived, _ := getInterviews(h, "?limit=50&archived=1")
	if len(store.gotArchived) == 0 || !store.gotArchived[0] {
		t.Fatalf("?archived=1 asked the store for archived = %v, want true first", store.gotArchived)
	}
	items, _ := archived["items"].([]any)
	if len(items) != 1 || items[0].(map[string]any)["id"] != "live" {
		t.Fatalf("archived view items = %v, want only the archived board", items)
	}
	if items[0].(map[string]any)["archivedAt"] == nil {
		t.Fatal("archived row has no archivedAt in the summary JSON")
	}
	if n, _ := archived["archivedCount"].(float64); int(n) != 1 {
		t.Fatalf("archived view archivedCount = %v, want 1", archived["archivedCount"])
	}

	rec = archiveRequest(h, "restore", "live")
	if rec.Code != http.StatusOK {
		t.Fatalf("restore status = %d body = %s", rec.Code, rec.Body.String())
	}
	working, _ = getInterviews(h, "?limit=50")
	if total, _ := working["total"].(float64); int(total) != 3 {
		t.Fatalf("working list total after restore = %v, want 3", working["total"])
	}
}

func TestArchiveIsOwnerOnly(t *testing.T) {
	store := newArchiveStore()
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "someone-else"}})
	if rec := archiveRequest(h, "archive", "live"); rec.Code != http.StatusNotFound {
		t.Fatalf("foreign archive status = %d, want 404", rec.Code)
	}
	if store.rows[0].ArchivedAt != nil {
		t.Fatal("a foreign caller archived the owner's board")
	}

	anon := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner", IsAnonymous: true}})
	store.archiveCalls = 0
	for _, action := range []string{"archive", "restore"} {
		if rec := archiveRequest(anon, action, "live"); rec.Code != http.StatusUnauthorized {
			t.Fatalf("anonymous %s status = %d, want 401", action, rec.Code)
		}
	}
	if store.archiveCalls != 0 {
		t.Fatalf("anonymous caller reached the store %d times", store.archiveCalls)
	}

	if rec := archiveRequest(NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}}),
		"archive", "missing"); rec.Code != http.StatusNotFound {
		t.Fatalf("missing board archive status = %d, want 404", rec.Code)
	}
}

// An archived board that was never ended still holds its interview_boards
// slot, so the counting fallback must look at both sides of the list.
func TestActiveBoardCountFallbackIncludesArchivedOpenBoards(t *testing.T) {
	store := newArchiveStore()
	at := time.Now()
	store.rows[0].ArchivedAt = &at
	h := NewHandler(store, pageAuth{})
	n, err := h.activeBoardCount(context.Background(), &identitykit.Profile{ID: "owner"})
	if err != nil {
		t.Fatal(err)
	}
	if n != 2 {
		t.Fatalf("active boards = %d, want 2 (live archived + draft; ended excluded)", n)
	}
}
