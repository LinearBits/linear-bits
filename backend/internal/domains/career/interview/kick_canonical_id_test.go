package interview

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestKickByUppercaseIDEjectsTheLiveSocket(t *testing.T) {
	owner := "0f8fad5b-d9cb-469f-a165-70867728950e"
	guest := "7c9e6679-7425-40de-944b-e07fc1f90ae7"
	room := "PERSONALROOM1"
	store := &admissionStore{
		session: &InterviewSession{
			ID: "sess-1", OwnerProfileID: &owner, RoomCode: &room,
			GuestToken: "invite", GuestLinkEnabled: true, Status: "active",
		},
		participants: map[string]*InterviewParticipant{
			guest: {ProfileID: guest, Role: "guest", AdmissionStatus: AdmissionApproved},
		},
	}
	host := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	WithRoomEjector(store)(host)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/interviews/sessions/sess-1/participants/x/kick", nil)
	req.SetPathValue("id", "sess-1")
	req.SetPathValue("profileId", strings.ToUpper(guest))
	host.handleKickParticipant(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("kick status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.ejected) != 1 || store.ejected[0] != guest {
		t.Fatalf("ejected=%v, want the canonical %s", store.ejected, guest)
	}
}

func TestHostCannotKickThemselvesByUppercaseID(t *testing.T) {
	owner := "0f8fad5b-d9cb-469f-a165-70867728950e"
	room := "PERSONALROOM1"
	store := &admissionStore{
		session: &InterviewSession{
			ID: "sess-1", OwnerProfileID: &owner, RoomCode: &room, Status: "active",
		},
		participants: map[string]*InterviewParticipant{
			owner: {ProfileID: owner, Role: "host", AdmissionStatus: AdmissionApproved},
		},
	}
	host := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/interviews/sessions/sess-1/participants/x/kick", nil)
	req.SetPathValue("id", "sess-1")
	req.SetPathValue("profileId", strings.ToUpper(owner))
	host.handleKickParticipant(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("self-kick status=%d, want 400", rec.Code)
	}
}

type panicSessionLookupStore struct {
	*admissionStore
}

func (s *panicSessionLookupStore) GetInterviewSession(context.Context, string) (*InterviewSession, error) {
	panic("simulated store panic during ended grace eject")
}

func TestEjectGuestsAfterEndRecoversPanicInScheduledCallback(t *testing.T) {
	origSchedule := scheduleEndedEject
	t.Cleanup(func() { scheduleEndedEject = origSchedule })
	scheduleEndedEject = func(_ time.Duration, f func()) { f() }

	room := "PERSONALROOM1"
	store := &panicSessionLookupStore{admissionStore: &admissionStore{}}
	host := NewHandler(store, pageAuth{})
	WithRoomEjector(store)(host)

	// Must recover the timer callback panic instead of crashing the process.
	host.ejectGuestsAfterEnd(&InterviewSession{ID: "sess-panic", RoomCode: &room})
}
