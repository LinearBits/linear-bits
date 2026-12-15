package interview

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// fullWaitingRoomStore answers a new join request the way the capped SQL does
// once MaxPendingJoinRequests guests are already waiting.
type fullWaitingRoomStore struct{ admissionStore }

func (s *fullWaitingRoomStore) UpsertJoinRequest(
	context.Context, string, string, string,
) (*InterviewParticipant, error) {
	return nil, ErrWaitingRoomFull
}

func waitingRoomSession(owner string) *InterviewSession {
	room := "PERSONALROOM1"
	return &InterviewSession{
		ID:               "sess-1",
		OwnerProfileID:   &owner,
		RoomCode:         &room,
		GuestToken:       "invite",
		GuestLinkEnabled: true,
		Status:           "active",
	}
}

// A leaked invite link let anyone add a waiting-room row, without bound, to a
// roster the host console reads every few seconds. Past the cap the request is
// a retryable 429, not a 500 or a silent success.
func TestJoinRequestRefusedWhileTheWaitingRoomIsFull(t *testing.T) {
	store := &fullWaitingRoomStore{admissionStore{session: waitingRoomSession("owner-1")}}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "guest-9", IsAnonymous: true}})
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/interviews/token/invite/join-request",
		strings.NewReader(`{"displayName":"Ada"}`))
	req.SetPathValue("token", "invite")
	h.handleJoinRequest(rec, req)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want 429; body = %s", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") == "" {
		t.Fatal("a full waiting room must say when to ask again (Retry-After)")
	}
	if !strings.Contains(rec.Body.String(), "waiting room is full") {
		t.Fatalf("body = %s", rec.Body.String())
	}
}

func listRoster(t *testing.T, h *Handler, query string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/interviews/sessions/sess-1/participants"+query, nil)
	req.SetPathValue("id", "sess-1")
	h.handleListParticipants(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("roster status = %d body = %s", rec.Code, rec.Body.String())
	}
	return rec
}

// The roster is bounded, and the envelope says how many guests each state
// really holds, so the console can show what the page left out.
func TestParticipantRosterIsBoundedAndCountsWhatItLeavesOut(t *testing.T) {
	owner := "owner-1"
	participants := map[string]*InterviewParticipant{
		owner: {ProfileID: owner, Role: "host", AdmissionStatus: AdmissionApproved},
	}
	for i := 0; i < MaxRosterRows+20; i++ {
		id := fmt.Sprintf("guest-%03d", i)
		status := AdmissionPending
		if i%3 == 0 {
			status = AdmissionKicked
		}
		participants[id] = &InterviewParticipant{ProfileID: id, Role: "guest", AdmissionStatus: status}
	}
	store := &admissionStore{session: waitingRoomSession(owner), participants: participants}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})

	var page struct {
		Items      []InterviewParticipant `json:"items"`
		Counts     RosterCounts           `json:"counts"`
		Limit      int                    `json:"limit"`
		PendingCap int                    `json:"pendingCap"`
	}
	if err := json.Unmarshal(listRoster(t, h, "").Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if len(page.Items) != MaxRosterRows || page.Limit != MaxRosterRows {
		t.Fatalf("bare GET returned %d rows (limit %d), want the %d-row bound", len(page.Items), page.Limit, MaxRosterRows)
	}
	if err := json.Unmarshal(listRoster(t, h, "?limit=500").Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	if len(page.Items) != MaxRosterRows || page.Limit != MaxRosterRows {
		t.Fatalf("limit=500 returned %d rows (limit %d), want the %d-row bound", len(page.Items), page.Limit, MaxRosterRows)
	}
	want := RosterCounts{Pending: 80, Kicked: 40}
	if page.Counts != want {
		t.Fatalf("counts = %+v, want %+v (the host row is not a guest)", page.Counts, want)
	}
	if page.PendingCap != MaxPendingJoinRequests {
		t.Fatalf("pendingCap = %d, want %d", page.PendingCap, MaxPendingJoinRequests)
	}
}

// prevVersionStore answers a PATCH the way the repository does: the written
// row plus the version it replaced.
type prevVersionStore struct {
	drainStore
	previous time.Time
}

func (s *prevVersionStore) UpdateInterviewSession(
	_ context.Context, _, _ string, patch InterviewPatch,
) (*InterviewSession, bool, error) {
	s.updated++
	s.lastPatch = patch
	sess := s.copySession()
	sess.UpdatedAt = s.previous.Add(time.Second)
	prev := s.previous
	sess.PreviousUpdatedAt = &prev
	return sess, true, nil
}

// A board autosave carries no version. Its answer names the version it
// replaced, so the client adopts the new one only when that is the version it
// already knew: adopting it regardless let a stale notes save from the same tab
// overwrite notes another device had saved in between.
func TestAutosaveAckNamesTheVersionItReplaced(t *testing.T) {
	previous := time.Date(2026, 11, 16, 10, 0, 5, 123456000, time.UTC)
	store := &prevVersionStore{drainStore: *newDrainStore(), previous: previous}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: drainOwnerID}})
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPatch, "/api/interviews/session-1?return=minimal",
		strings.NewReader(`{"canvas":{"nodes":[]}}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body = %s", rec.Code, rec.Body.String())
	}
	var ack struct {
		UpdatedAt         time.Time  `json:"updatedAt"`
		PreviousUpdatedAt *time.Time `json:"previousUpdatedAt"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &ack); err != nil {
		t.Fatal(err)
	}
	if ack.PreviousUpdatedAt == nil || !ack.PreviousUpdatedAt.Equal(previous) {
		t.Fatalf("minimal ack = %s, want previousUpdatedAt %s", rec.Body.String(), previous.Format(time.RFC3339Nano))
	}

	full := httptest.NewRecorder()
	mux.ServeHTTP(full, httptest.NewRequest(http.MethodPatch, "/api/interviews/session-1",
		strings.NewReader(`{"canvasLocked":true}`)))
	if !strings.Contains(full.Body.String(), `"previousUpdatedAt":"2026-11-16T10:00:05.123456Z"`) {
		t.Fatalf("full PATCH answer lacks previousUpdatedAt: %s", full.Body.String())
	}
}

// A read is not a write: GET must not grow a previousUpdatedAt a client could
// mistake for a write's.
func TestSessionReadCarriesNoPreviousVersion(t *testing.T) {
	h, _ := drainHandler(true)
	rec := callRoute(h, "GET /api/interviews/{id}")
	if strings.Contains(rec.Body.String(), "previousUpdatedAt") {
		t.Fatalf("GET answered %s", rec.Body.String())
	}
}
