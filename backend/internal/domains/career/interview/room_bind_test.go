package interview

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeRoomHub struct {
	hosts  map[string]string
	issued map[string]string
}

func (f fakeRoomHub) EjectByPID(string, string) bool { return false }

func (f fakeRoomHub) HostPID(code string) (string, bool) {
	pid, ok := f.hosts[code]
	return pid, ok
}

func (f fakeRoomHub) IssuedTo(code string) (string, bool) {
	pid, ok := f.issued[code]
	return pid, ok
}

// hostOnlyHub predates code issuance: it reports live hosts and nothing else.
type hostOnlyHub struct{ hosts map[string]string }

func (f hostOnlyHub) EjectByPID(string, string) bool { return false }

func (f hostOnlyHub) HostPID(code string) (string, bool) {
	pid, ok := f.hosts[code]
	return pid, ok
}

// boundRoomStore is authAPIStore holding one existing session with a stored code.
type boundRoomStore struct {
	authAPIStore
	stored *InterviewSession
	reads  int
}

func (s *boundRoomStore) GetInterviewSession(context.Context, string) (*InterviewSession, error) {
	s.reads++
	return s.stored, nil
}

func patchRoomCode(h *Handler, code string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(
		http.MethodPatch, "/api/interviews/session-1",
		strings.NewReader(`{"roomCode":"`+code+`"}`),
	)
	req.SetPathValue("id", "session-1")
	h.handleUpdateInterview(rec, req)
	return rec
}

// A host could bind any unclaimed code, including a live arcade room they had
// only joined; AdmissionForRoom then gated that room's real players behind them.
func TestUpdateInterviewRefusesALiveRoomHostedByAnother(t *testing.T) {
	store := &authAPIStore{}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})
	WithRoomEjector(fakeRoomHub{
		hosts: map[string]string{
			"THEIRROOM123": "someone-else",
			"MYROOM123456": "owner",
			"ISSUEDTOME12": "someone-else",
		},
		// Issued to the caller, but someone else already holds the live host
		// seat: the live room wins.
		issued: map[string]string{"ISSUEDTOME12": "owner"},
	})(h)

	for _, code := range []string{"THEIRROOM123", "ISSUEDTOME12"} {
		if rec := patchRoomCode(h, code); rec.Code != http.StatusConflict {
			t.Fatalf("%s: status=%d want 409 body=%s", code, rec.Code, rec.Body.String())
		}
	}
	if store.updated != 0 {
		t.Fatal("a room hosted by someone else reached the store")
	}
	if rec := patchRoomCode(h, "MYROOM123456"); rec.Code != http.StatusOK {
		t.Fatalf("live room the caller hosts: status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
}

// The remaining squat: bind a code that is not live yet, before its owner
// opens the room. Only a code /new minted for the caller may be bound cold.
func TestUpdateInterviewBindsOnlyCodesIssuedToTheCaller(t *testing.T) {
	store := &boundRoomStore{}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})
	WithRoomEjector(fakeRoomHub{issued: map[string]string{
		"MINTEDFORME1": "owner",
		"MINTEDFORYOU": "someone-else",
	}})(h)

	if rec := patchRoomCode(h, "MINTEDFORME1"); rec.Code != http.StatusOK {
		t.Fatalf("issued code: status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if store.reads != 0 {
		t.Fatalf("an issued bind read the session %d times; want none", store.reads)
	}
	// Someone else's reservation, and a code nobody minted (guessed, leaked,
	// or expired), are both refused.
	for _, code := range []string{"MINTEDFORYOU", "NEVERMINTED1"} {
		if rec := patchRoomCode(h, code); rec.Code != http.StatusConflict {
			t.Fatalf("%s: status=%d want 409 body=%s", code, rec.Code, rec.Body.String())
		}
	}
	if store.updated != 1 {
		t.Fatalf("updated=%d, want only the issued bind to reach the store", store.updated)
	}
}

// After the reservation lapses the interview row is the record: re-saving the
// code it already holds stays idempotent, but only for its owner.
func TestUpdateInterviewReSavesItsOwnStoredCode(t *testing.T) {
	owner, room := "owner", "STOREDROOM12"
	store := &boundRoomStore{stored: &InterviewSession{
		ID: "session-1", OwnerProfileID: &owner, RoomCode: &room,
	}}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	WithRoomEjector(fakeRoomHub{})(h)
	if rec := patchRoomCode(h, room); rec.Code != http.StatusOK {
		t.Fatalf("stored code: status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if rec := patchRoomCode(h, "OTHERROOM123"); rec.Code != http.StatusConflict {
		t.Fatalf("a different unissued code: status=%d want 409", rec.Code)
	}

	intruder := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "intruder"}})
	WithRoomEjector(fakeRoomHub{})(intruder)
	if rec := patchRoomCode(intruder, room); rec.Code != http.StatusConflict {
		t.Fatalf("non-owner re-saving the stored code: status=%d want 409", rec.Code)
	}
}

// Clearing the code needs no ownership proof, and a hub that cannot report
// issuance keeps the older live-host-only rule.
func TestUpdateInterviewRoomCodeFallbacks(t *testing.T) {
	store := &authAPIStore{}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})
	WithRoomEjector(fakeRoomHub{})(h)
	if rec := patchRoomCode(h, ""); rec.Code != http.StatusOK {
		t.Fatalf("clear: status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}

	legacy := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})
	WithRoomEjector(hostOnlyHub{hosts: map[string]string{"THEIRROOM123": "someone-else"}})(legacy)
	if rec := patchRoomCode(legacy, "FRESHROOM123"); rec.Code != http.StatusOK {
		t.Fatalf("host-only hub, cold code: status=%d want 200", rec.Code)
	}
	if rec := patchRoomCode(legacy, "THEIRROOM123"); rec.Code != http.StatusConflict {
		t.Fatalf("host-only hub, live foreign room: status=%d want 409", rec.Code)
	}

	unwired := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})
	if rec := patchRoomCode(unwired, "ANYROOM12345"); rec.Code != http.StatusOK {
		t.Fatalf("no hub: status=%d want 200", rec.Code)
	}
}
