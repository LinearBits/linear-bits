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

type recordingRevoker struct{ docs []string }

func (r *recordingRevoker) RevokeDocument(doc string) { r.docs = append(r.docs, doc) }

// The relay re-checks live connections once a minute: an end, a kick or a
// lock used to reach a connected guest's board only on that sweep, and a
// modified client kept writing to the "final" board meanwhile.
func TestEndLockAndKickHaveTheRelayRecheckTheBoardNow(t *testing.T) {
	owner, room := "owner-1", "PERSONALROOM1"
	restore := scheduleEndedEject
	scheduleEndedEject = func(time.Duration, func()) {}
	t.Cleanup(func() { scheduleEndedEject = restore })
	want := []string{"interview:sess-1", room}

	run := func(name string, act func(h *Handler) *httptest.ResponseRecorder) {
		t.Run(name, func(t *testing.T) {
			store := endedRoomStore(owner, room)
			store.session.Status = "active"
			h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
			WithRoomEjector(store)(h)
			revoker := &recordingRevoker{}
			WithDocumentRevoker(revoker)(h)
			if rec := act(h); rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if strings.Join(revoker.docs, ",") != strings.Join(want, ",") {
				t.Fatalf("revoked %v, want %v", revoker.docs, want)
			}
		})
	}
	run("end", func(h *Handler) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/interviews/sess-1/end", nil)
		req.SetPathValue("id", "sess-1")
		h.handleEndInterview(rec, req)
		return rec
	})
	run("lock", func(h *Handler) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, "/api/interviews/sess-1", strings.NewReader(`{"canvasLocked":true}`))
		req.SetPathValue("id", "sess-1")
		h.handleUpdateInterview(rec, req)
		return rec
	})
	run("kick", func(h *Handler) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/interviews/sessions/sess-1/participants/guest-1/kick", nil)
		req.SetPathValue("id", "sess-1")
		req.SetPathValue("profileId", "guest-1")
		h.handleKickParticipant(rec, req)
		return rec
	})
}

func TestUpdateInterviewRoomRotateAndClearEjectGuestsAndRevokeOldDocument(t *testing.T) {
	owner, oldRoom, newRoom := "owner-1", "OLDROOM01", "NEWROOM02"
	for _, tc := range []struct {
		name     string
		nextRoom string
		wantDocs []string
	}{
		{"rotate", newRoom, []string{oldRoom, "interview:sess-1", newRoom}},
		{"clear", "", []string{oldRoom, "interview:sess-1"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			curRoom := oldRoom
			store := &admissionStore{
				session: &InterviewSession{
					ID: "sess-1", OwnerProfileID: &owner, RoomCode: &curRoom, Status: "active",
				},
				participants: map[string]*InterviewParticipant{
					owner:     {ProfileID: owner, Role: "host", AdmissionStatus: AdmissionApproved},
					"guest-1": {ProfileID: "guest-1", Role: "guest", AdmissionStatus: AdmissionApproved},
				},
			}
			h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
			WithRoomEjector(store)(h)
			revoker := &recordingRevoker{}
			WithDocumentRevoker(revoker)(h)

			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPatch, "/api/interviews/sess-1",
				strings.NewReader(`{"roomCode":"`+tc.nextRoom+`"}`))
			req.SetPathValue("id", "sess-1")
			// Simulate UpdateInterviewSession persisting the patched room code on s.session.
			if tc.nextRoom == "" {
				store.session = &InterviewSession{
					ID: "sess-1", OwnerProfileID: &owner, RoomCode: &curRoom, Status: "active",
				}
			}
			origRoom := curRoom
			wrappingStore := &roomMutatingStore{admissionStore: store, origRoom: origRoom}
			h.repo = wrappingStore
			h.handleUpdateInterview(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if len(store.ejected) != 1 || store.ejected[0] != "guest-1" {
				t.Fatalf("ejected=%v, want [guest-1]", store.ejected)
			}
			if strings.Join(revoker.docs, ",") != strings.Join(tc.wantDocs, ",") {
				t.Fatalf("revoked=%v, want %v", revoker.docs, tc.wantDocs)
			}
		})
	}
}

type roomMutatingStore struct {
	*admissionStore
	origRoom string
}

func (s *roomMutatingStore) UpdateInterviewSession(
	ctx context.Context, id, owner string, patch InterviewPatch,
) (*InterviewSession, bool, error) {
	sess, ok, err := s.admissionStore.UpdateInterviewSession(ctx, id, owner, patch)
	if !ok || err != nil {
		return sess, ok, err
	}
	updated := *sess
	prev := s.origRoom
	updated.PreviousRoomCode = &prev
	if patch.RoomCode != nil {
		if strings.TrimSpace(*patch.RoomCode) == "" {
			updated.RoomCode = nil
		} else {
			code := strings.TrimSpace(*patch.RoomCode)
			updated.RoomCode = &code
		}
	}
	s.session = &updated
	return &updated, true, nil
}
