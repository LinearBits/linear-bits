package interview

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type admissionStore struct {
	authAPIStore
	session      *InterviewSession
	participants map[string]*InterviewParticipant
	ejected      []string
	deleted      []string
	updates      []InterviewPatch
	ends         int
}

func (s *admissionStore) GetInterviewSessionByToken(_ context.Context, token string) (*InterviewSession, error) {
	if s.session != nil && s.session.GuestToken == token {
		return s.session, nil
	}
	return nil, nil
}

func (s *admissionStore) GetInterviewSession(_ context.Context, id string) (*InterviewSession, error) {
	if s.session != nil && s.session.ID == id {
		return s.session, nil
	}
	return nil, nil
}

func (s *admissionStore) GetInterviewSessionByRoomCode(_ context.Context, code string) (*InterviewSession, error) {
	if s.session != nil && s.session.RoomCode != nil && *s.session.RoomCode == code {
		return s.session, nil
	}
	return nil, nil
}

// Status-blind, like the SQL it stands in for.
func (s *admissionStore) GetInterviewSessionAccessByRoomCodeAny(_ context.Context, code string) (*InterviewSession, error) {
	if s.session != nil && s.session.RoomCode != nil && *s.session.RoomCode == code {
		return s.session, nil
	}
	return nil, nil
}

func (s *admissionStore) DeleteInterviewSession(_ context.Context, id, owner string) (bool, error) {
	if s.session == nil || s.session.ID != id || s.session.OwnerProfileID == nil || *s.session.OwnerProfileID != owner {
		return false, nil
	}
	if s.session.Status == "active" && s.session.RoomCode != nil {
		return false, nil
	}
	s.deleted = append(s.deleted, id)
	s.session = nil
	return true, nil
}

func (s *admissionStore) UpdateInterviewSession(
	_ context.Context, id, owner string, patch InterviewPatch,
) (*InterviewSession, bool, error) {
	if s.session == nil || s.session.ID != id || s.session.OwnerProfileID == nil || *s.session.OwnerProfileID != owner {
		return nil, false, nil
	}
	s.updates = append(s.updates, patch)
	return s.session, true, nil
}

func (s *admissionStore) UpsertJoinRequest(
	_ context.Context, sessionID, profileID, displayName string,
) (*InterviewParticipant, error) {
	if s.participants == nil {
		s.participants = map[string]*InterviewParticipant{}
	}
	if existing := s.participants[profileID]; existing != nil {
		existing.DisplayName = displayName
		return existing, nil
	}
	p := &InterviewParticipant{
		ProfileID:       profileID,
		Role:            "guest",
		AdmissionStatus: AdmissionPending,
		DisplayName:     displayName,
	}
	s.participants[profileID] = p
	_ = sessionID
	return p, nil
}

func (s *admissionStore) ListParticipants(context.Context, string) ([]InterviewParticipant, error) {
	out := make([]InterviewParticipant, 0, len(s.participants))
	for _, p := range s.participants {
		out = append(out, *p)
	}
	return out, nil
}

func (s *admissionStore) GetParticipant(_ context.Context, _, profileID string) (*InterviewParticipant, error) {
	if p := s.participants[profileID]; p != nil {
		return p, nil
	}
	return nil, nil
}

func (s *admissionStore) UpdateParticipantAdmission(
	_ context.Context, _, profileID, status string,
) (*InterviewParticipant, bool, error) {
	p := s.participants[profileID]
	if p == nil {
		return nil, false, nil
	}
	p.AdmissionStatus = status
	return p, true, nil
}

func (s *admissionStore) EndInterviewSession(_ context.Context, id, owner string) (*InterviewSession, bool, error) {
	if s.session == nil || s.session.ID != id || s.session.OwnerProfileID == nil || *s.session.OwnerProfileID != owner {
		return nil, false, nil
	}
	s.session.Status = "ended"
	// Like the SQL: coalesce(ended_at, now()), so each end after a reopen differs.
	if s.session.EndedAt == nil {
		s.ends++
		at := time.Unix(1_800_000_000+int64(s.ends), 0)
		s.session.EndedAt = &at
	}
	return s.session, true, nil
}

func (s *admissionStore) EjectByPID(_, pid string) bool {
	s.ejected = append(s.ejected, pid)
	return true
}

func TestJoinRequestThenApprove(t *testing.T) {
	owner := "owner-1"
	room := "PERSONALROOM1"
	store := &admissionStore{
		session: &InterviewSession{
			ID:               "sess-1",
			OwnerProfileID:   &owner,
			RoomCode:         &room,
			GuestToken:       "invite",
			GuestLinkEnabled: true,
			Status:           "active",
		},
		participants: map[string]*InterviewParticipant{},
	}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "guest-1", IsAnonymous: true}})
	WithRoomEjector(store)(h)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(
		http.MethodPost, "/api/interviews/token/invite/join-request",
		strings.NewReader(`{"displayName":"Ada"}`),
	)
	req.SetPathValue("token", "invite")
	h.handleJoinRequest(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("join status=%d body=%s", rec.Code, rec.Body.String())
	}

	allowed, isInterview, _, err := h.AdmissionForRoom(context.Background(), room, "guest-1")
	if err != nil || !isInterview || allowed {
		t.Fatalf("pending guest allowed=%v isInterview=%v err=%v", allowed, isInterview, err)
	}

	host := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	WithRoomEjector(store)(host)
	approve := httptest.NewRecorder()
	areq := httptest.NewRequest(
		http.MethodPost, "/api/interviews/sessions/sess-1/participants/guest-1/approve", nil,
	)
	areq.SetPathValue("id", "sess-1")
	areq.SetPathValue("profileId", "guest-1")
	host.handleApproveParticipant(approve, areq)
	if approve.Code != http.StatusOK {
		t.Fatalf("approve status=%d body=%s", approve.Code, approve.Body.String())
	}

	allowed, _, _, err = h.AdmissionForRoom(context.Background(), room, "guest-1")
	if err != nil || !allowed {
		t.Fatalf("approved guest allowed=%v err=%v", allowed, err)
	}

	kick := httptest.NewRecorder()
	kreq := httptest.NewRequest(
		http.MethodPost, "/api/interviews/sessions/sess-1/participants/guest-1/kick", nil,
	)
	kreq.SetPathValue("id", "sess-1")
	kreq.SetPathValue("profileId", "guest-1")
	host.handleKickParticipant(kick, kreq)
	if kick.Code != http.StatusOK {
		t.Fatalf("kick status=%d body=%s", kick.Code, kick.Body.String())
	}
	if len(store.ejected) != 1 || store.ejected[0] != "guest-1" {
		t.Fatalf("ejected=%v", store.ejected)
	}
	allowed, _, _, err = h.AdmissionForRoom(context.Background(), room, "guest-1")
	if err != nil || allowed {
		t.Fatalf("kicked guest allowed=%v err=%v", allowed, err)
	}
}

func endedRoomStore(owner, room string) *admissionStore {
	return &admissionStore{
		session: &InterviewSession{
			ID:               "sess-1",
			OwnerProfileID:   &owner,
			RoomCode:         &room,
			GuestToken:       "invite",
			GuestLinkEnabled: true,
			Status:           "ended",
		},
		participants: map[string]*InterviewParticipant{
			"guest-1": {ProfileID: "guest-1", Role: "guest", AdmissionStatus: AdmissionApproved},
		},
	}
}

// An ended session keeps its room code. The status-filtered lookup answered
// "no interview here", so the hub treated the code as an open arcade room and
// let anyone holding it in — the guest approved for the live run included.
func TestAdmissionForRoomEndedSessionStaysAnInterviewRoom(t *testing.T) {
	owner, room := "owner-1", "PERSONALROOM1"
	store := endedRoomStore(owner, room)
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})

	for _, pid := range []string{"guest-1", "stranger", ""} {
		allowed, isInterview, gotOwner, err := h.AdmissionForRoom(context.Background(), room, pid)
		if err != nil || !isInterview || allowed {
			t.Fatalf("%q on an ended room: allowed=%v isInterview=%v err=%v; want closed interview room",
				pid, allowed, isInterview, err)
		}
		// Whoever asks, the hub learns whose room it is.
		if gotOwner != owner {
			t.Fatalf("%q on an ended room: owner=%q, want %q", pid, gotOwner, owner)
		}
	}
	// The owner reviews the ended board in debrief, which rejoins the room.
	allowed, isInterview, _, err := h.AdmissionForRoom(context.Background(), room, owner)
	if err != nil || !isInterview || !allowed {
		t.Fatalf("owner on an ended room: allowed=%v isInterview=%v err=%v", allowed, isInterview, err)
	}
	// A code no interview ever held is still an open arcade room.
	allowed, isInterview, _, err = h.AdmissionForRoom(context.Background(), "ARCADEROOM12", "anyone")
	if err != nil || isInterview || !allowed {
		t.Fatalf("arcade room: allowed=%v isInterview=%v err=%v", allowed, isInterview, err)
	}
}

// Ending writes the final code snapshot into canvas, then the host leaves and
// the persistence hook flushes one more whiteboard-only canvas over it. The
// board is sealed with the session; debrief fields stay writable.
func TestUpdateInterviewRefusesCanvasOnEndedSession(t *testing.T) {
	owner, room := "owner-1", "PERSONALROOM1"
	store := endedRoomStore(owner, room)
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})

	patch := func(body string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, "/api/interviews/sess-1", strings.NewReader(body))
		req.SetPathValue("id", "sess-1")
		h.handleUpdateInterview(rec, req)
		return rec
	}
	if rec := patch(`{"canvas":{"elements":[]}}`); rec.Code != http.StatusConflict {
		t.Fatalf("canvas on ended: status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.updates) != 0 {
		t.Fatalf("canvas write reached the store on an ended session: %+v", store.updates)
	}
	if rec := patch(`{"notes":"strong on graphs","recommendation":"hire"}`); rec.Code != http.StatusOK {
		t.Fatalf("debrief fields on ended: status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if len(store.updates) != 1 || store.updates[0].Notes == nil {
		t.Fatalf("debrief patch did not reach the store: %+v", store.updates)
	}

	store.session.Status = "active"
	if rec := patch(`{"canvas":{"elements":[]}}`); rec.Code != http.StatusOK {
		t.Fatalf("canvas on active: status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
}

// Turning the invite link off already revokes guests from the collab document;
// the hub room used to keep admitting the approved ones and kept their sockets.
func TestDisabledGuestLinkClosesTheRoomToGuests(t *testing.T) {
	owner, room := "owner-1", "PERSONALROOM1"
	store := endedRoomStore(owner, room)
	store.session.Status = "active"
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	WithRoomEjector(store)(h)

	if allowed, _, _, err := h.AdmissionForRoom(context.Background(), room, "guest-1"); err != nil || !allowed {
		t.Fatalf("approved guest with the link on: allowed=%v err=%v", allowed, err)
	}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPatch, "/api/interviews/sess-1", strings.NewReader(`{"guestLinkEnabled":false}`))
	req.SetPathValue("id", "sess-1")
	h.handleUpdateInterview(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("disable link: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.ejected) != 1 || store.ejected[0] != "guest-1" {
		t.Fatalf("ejected=%v, want the approved guest", store.ejected)
	}
	store.session.GuestLinkEnabled = false
	if allowed, isInterview, _, err := h.AdmissionForRoom(context.Background(), room, "guest-1"); err != nil || !isInterview || allowed {
		t.Fatalf("approved guest with the link off: allowed=%v isInterview=%v err=%v", allowed, isInterview, err)
	}
	if allowed, _, _, err := h.AdmissionForRoom(context.Background(), room, owner); err != nil || !allowed {
		t.Fatalf("owner with the link off: allowed=%v err=%v", allowed, err)
	}
}

// Ending refused new connections but left approved guests' live-room sockets
// open, so a client ignoring the end message kept the host's live data.
func TestEndingTheInterviewEjectsApprovedGuestsAfterTheEndMessage(t *testing.T) {
	owner, room := "owner-1", "PERSONALROOM1"
	var pending []func()
	restore := scheduleEndedEject
	scheduleEndedEject = func(_ time.Duration, f func()) { pending = append(pending, f) }
	t.Cleanup(func() { scheduleEndedEject = restore })

	end := func(store *admissionStore) {
		t.Helper()
		h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
		WithRoomEjector(store)(h)
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/interviews/sess-1/end", nil)
		req.SetPathValue("id", "sess-1")
		h.handleEndInterview(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("end: status=%d body=%s", rec.Code, rec.Body.String())
		}
		if len(store.ejected) != 0 {
			t.Fatalf("ejected=%v before the end message had time to land", store.ejected)
		}
	}

	store := endedRoomStore(owner, room)
	store.session.Status = "active"
	end(store)
	if len(pending) != 1 {
		t.Fatalf("scheduled ejects=%d, want 1", len(pending))
	}
	pending[0]()
	if len(store.ejected) != 1 || store.ejected[0] != "guest-1" {
		t.Fatalf("ejected=%v, want the approved guest", store.ejected)
	}

	// Reopened inside the grace window: the reopen handles its own guests.
	pending = nil
	reopened := endedRoomStore(owner, room)
	reopened.session.Status = "active"
	end(reopened)
	reopened.session.Status = "active"
	pending[0]()
	if len(reopened.ejected) != 0 {
		t.Fatalf("ejected=%v after a reopen", reopened.ejected)
	}
}

// End → reopen → end inside the grace: the first end's timer found the session
// ended again and ejected the guests the host approved after the reopen
// without the second end's grace, so they saw "removed" instead of "ended".
func TestEndedEjectSkipsWhenTheSessionWasReopenedAndEndedAgain(t *testing.T) {
	owner, room := "owner-1", "PERSONALROOM1"
	var pending []func()
	restore := scheduleEndedEject
	scheduleEndedEject = func(_ time.Duration, f func()) { pending = append(pending, f) }
	t.Cleanup(func() { scheduleEndedEject = restore })

	store := endedRoomStore(owner, room)
	store.session.Status = "active"
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	WithRoomEjector(store)(h)
	end := func() {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/interviews/sess-1/end", nil)
		req.SetPathValue("id", "sess-1")
		h.handleEndInterview(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("end: status=%d body=%s", rec.Code, rec.Body.String())
		}
	}

	end()
	// Reopen (ended_at cleared) and end again before the first grace runs out.
	store.session.Status, store.session.EndedAt = "active", nil
	end()
	if len(pending) != 2 {
		t.Fatalf("scheduled ejects=%d, want 2", len(pending))
	}
	pending[0]()
	if len(store.ejected) != 0 {
		t.Fatalf("the first end's timer ejected %v during the second end's grace", store.ejected)
	}
	pending[1]()
	if len(store.ejected) != 1 || store.ejected[0] != "guest-1" {
		t.Fatalf("ejected=%v, want the approved guest after the second end's grace", store.ejected)
	}
}

func deleteSession(h *Handler, id string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodDelete, "/api/interviews/"+id, nil)
	req.SetPathValue("id", id)
	h.handleDeleteInterview(rec, req)
	return rec
}

// Drafts (active, never bound to a room) had no way out of the list: nothing
// opened them and nothing removed them. Ended sessions can go too; a live room
// is ended first.
func TestDeleteInterviewDraftsAndEndedOnly(t *testing.T) {
	owner, room := "owner-1", "PERSONALROOM1"

	live := &admissionStore{session: &InterviewSession{
		ID: "sess-1", OwnerProfileID: &owner, RoomCode: &room, Status: "active",
	}}
	h := NewHandler(live, pageAuth{profile: &identitykit.Profile{ID: owner}})
	if rec := deleteSession(h, "sess-1"); rec.Code != http.StatusConflict {
		t.Fatalf("live room: status=%d want 409 body=%s", rec.Code, rec.Body.String())
	}
	if len(live.deleted) != 0 {
		t.Fatalf("live room reached the store: %v", live.deleted)
	}

	draft := &admissionStore{session: &InterviewSession{
		ID: "sess-1", OwnerProfileID: &owner, Status: "active",
	}}
	h = NewHandler(draft, pageAuth{profile: &identitykit.Profile{ID: owner}})
	if rec := deleteSession(h, "sess-1"); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"deleted":true`) {
		t.Fatalf("draft: status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(draft.deleted) != 1 {
		t.Fatalf("draft delete calls=%v want 1", draft.deleted)
	}
	// Gone now: a repeat is a plain 404, not a 500.
	if rec := deleteSession(h, "sess-1"); rec.Code != http.StatusNotFound {
		t.Fatalf("repeat delete: status=%d want 404", rec.Code)
	}

	ended := endedRoomStore(owner, room)
	h = NewHandler(ended, pageAuth{profile: &identitykit.Profile{ID: owner}})
	if rec := deleteSession(h, "sess-1"); rec.Code != http.StatusOK {
		t.Fatalf("ended: status=%d body=%s", rec.Code, rec.Body.String())
	}

	foreign := endedRoomStore(owner, room)
	h = NewHandler(foreign, pageAuth{profile: &identitykit.Profile{ID: "intruder"}})
	if rec := deleteSession(h, "sess-1"); rec.Code != http.StatusNotFound {
		t.Fatalf("non-owner: status=%d want 404", rec.Code)
	}
	if len(foreign.deleted) != 0 {
		t.Fatal("non-owner delete reached the store")
	}

	anon := NewHandler(foreign, pageAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}})
	if rec := deleteSession(anon, "sess-1"); rec.Code != http.StatusUnauthorized {
		t.Fatalf("anonymous: status=%d want 401", rec.Code)
	}
}

func TestApproveParticipantGuestAllowance(t *testing.T) {
	freeGuests := 1
	paidGuests := 9
	defs := map[string]entitlement.EntitlementDef{
		entitlementkit.MeterBoardGuests: {
			Key: entitlementkit.MeterBoardGuests, Kind: "meter", Unit: "guest", ResetPeriod: "never", Active: true,
		},
	}
	rules := []entitlement.GrantRule{
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.MeterBoardGuests, Amount: &freeGuests,
		},
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.MeterBoardGuests, Amount: &paidGuests,
		},
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "starter",
			EntitlementKey: entitlementkit.MeterBoardGuests, Amount: &paidGuests,
		},
	}
	engine := entitlement.NewMemoryEngine(nil, rules, defs)

	owner := "owner-host"
	sessionID := "sess-1"

	setupHost := func(planID, subStatus string) (*Handler, *admissionStore) {
		store := &admissionStore{
			session: &InterviewSession{
				ID: sessionID, OwnerProfileID: &owner, Status: "active",
			},
			participants: map[string]*InterviewParticipant{},
		}
		host := NewHandler(store, pageAuth{profile: &identitykit.Profile{
			ID: owner, PlanID: planID, SubscriptionStatus: subStatus,
		}})
		WithEntitlementEngine(engine)(host)
		return host, store
	}

	approveGuest := func(h *Handler, store *admissionStore, guestID string) *httptest.ResponseRecorder {
		if store.participants[guestID] == nil {
			store.participants[guestID] = &InterviewParticipant{
				ProfileID: guestID, Role: "guest", AdmissionStatus: AdmissionPending,
			}
		}
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/interviews/sessions/"+sessionID+"/participants/"+guestID+"/approve", nil)
		req.SetPathValue("id", sessionID)
		req.SetPathValue("profileId", guestID)
		h.handleApproveParticipant(rec, req)
		return rec
	}

	t.Run("free host can approve 1 guest, second guest is blocked", func(t *testing.T) {
		h, store := setupHost("free", "")
		rec1 := approveGuest(h, store, "guest-1")
		if rec1.Code != http.StatusOK {
			t.Fatalf("first guest approve status=%d, body=%s", rec1.Code, rec1.Body.String())
		}
		// Re-approving existing guest is free
		rec1Again := approveGuest(h, store, "guest-1")
		if rec1Again.Code != http.StatusOK {
			t.Fatalf("re-approve existing guest status=%d, body=%s", rec1Again.Code, rec1Again.Body.String())
		}
		// Approving 2nd guest fails with 402
		rec2 := approveGuest(h, store, "guest-2")
		if rec2.Code != http.StatusPaymentRequired {
			t.Fatalf("second guest approve status=%d, want 402; body=%s", rec2.Code, rec2.Body.String())
		}
		var body struct {
			Reason string `json:"reason"`
			Key    string `json:"key"`
			Limit  int    `json:"limit"`
		}
		_ = json.Unmarshal(rec2.Body.Bytes(), &body)
		if body.Reason != "usage_limit_reached" || body.Key != entitlementkit.MeterBoardGuests || body.Limit != 1 {
			t.Fatalf("unexpected denial body: %+v", body)
		}
	})

	for _, plan := range []string{"starter", "pro"} {
		t.Run(plan+" host can approve nine guests", func(t *testing.T) {
			h, store := setupHost(plan, "active")
			for i := 1; i <= 9; i++ {
				rec := approveGuest(h, store, fmt.Sprintf("guest-%d", i))
				if rec.Code != http.StatusOK {
					t.Fatalf("guest %d approve status=%d, body=%s", i, rec.Code, rec.Body.String())
				}
			}
			rec10 := approveGuest(h, store, "guest-10")
			if rec10.Code != http.StatusPaymentRequired {
				t.Fatalf("tenth guest approve status=%d, want 402; body=%s", rec10.Code, rec10.Body.String())
			}
		})
	}
}

type limitRecordingStore struct {
	*admissionStore
	limits []int
}

func (s *limitRecordingStore) ApproveParticipantWithinLimit(ctx context.Context, sessionID, profileID string, limit int) (*InterviewParticipant, bool, error) {
	s.limits = append(s.limits, limit)
	return s.UpdateParticipantAdmission(ctx, sessionID, profileID, AdmissionApproved)
}

func (s *limitRecordingStore) CreateInterviewSessionWithinLimit(context.Context, string, string, string, int) (*InterviewSession, error) {
	return nil, errors.New("unused")
}

func (s *limitRecordingStore) ReopenInterviewSessionWithinLimit(context.Context, string, string, int) (*InterviewSession, bool, error) {
	return nil, false, errors.New("unused")
}

// Re-approving an approved guest used to skip the locked count; racing a kick
// and another approve, it seated more guests than the host's plan allows.
func TestReapprovingAnApprovedGuestStillTakesTheLockedCount(t *testing.T) {
	one := 1
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
		EntitlementKey: entitlementkit.MeterBoardGuests, Amount: &one,
	}}, map[string]entitlement.EntitlementDef{entitlementkit.MeterBoardGuests: {
		Key: entitlementkit.MeterBoardGuests, Kind: "meter", Unit: "guest", ResetPeriod: "never", Active: true,
	}})
	owner := "owner-host"
	store := &limitRecordingStore{admissionStore: &admissionStore{
		session: &InterviewSession{ID: "sess-1", OwnerProfileID: &owner, Status: "active"},
		participants: map[string]*InterviewParticipant{
			"guest-1": {ProfileID: "guest-1", Role: "guest", AdmissionStatus: AdmissionApproved},
		},
	}}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner, PlanID: "free"}})
	WithEntitlementEngine(engine)(h)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/interviews/sessions/sess-1/participants/guest-1/approve", nil)
	req.SetPathValue("id", "sess-1")
	req.SetPathValue("profileId", "guest-1")
	h.handleApproveParticipant(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("re-approve status=%d body=%s", rec.Code, rec.Body.String())
	}
	if len(store.limits) != 1 || store.limits[0] != 1 {
		t.Fatalf("locked approvals = %v, want one with the plan's limit 1", store.limits)
	}
}

// resetStore resets admissions the way ResetInterviewGuestAdmissions does.
type resetStore struct{ *admissionStore }

func (s resetStore) resetGuests() (*InterviewSession, bool, error) {
	for _, p := range s.participants {
		if p.Role != "host" && p.AdmissionStatus == AdmissionApproved {
			p.AdmissionStatus = AdmissionPending
		}
	}
	return s.session, true, nil
}

func (s resetStore) RotateInterviewToken(context.Context, string, string) (*InterviewSession, bool, error) {
	return s.resetGuests()
}

func (s resetStore) ReopenInterviewSession(context.Context, string, string) (*InterviewSession, bool, error) {
	return s.resetGuests()
}

// Reopen and rotate-token send approved guests back to the waiting room, but
// admission only gates the next join: their open sockets stayed in the room.
func TestGuestResetEjectsTheirLiveConnections(t *testing.T) {
	for _, route := range []string{"rotate-token", "reopen"} {
		t.Run(route, func(t *testing.T) {
			owner, room := "owner-1", "PERSONALROOM1"
			store := resetStore{&admissionStore{
				session: &InterviewSession{
					ID: "sess-1", OwnerProfileID: &owner, RoomCode: &room, Status: "active",
				},
				participants: map[string]*InterviewParticipant{
					owner:     {ProfileID: owner, Role: "host", AdmissionStatus: AdmissionApproved},
					"guest-1": {ProfileID: "guest-1", Role: "guest", AdmissionStatus: AdmissionApproved},
					"kicked":  {ProfileID: "kicked", Role: "guest", AdmissionStatus: AdmissionKicked},
				},
			}}
			h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
			WithRoomEjector(store)(h)
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/api/interviews/sess-1/"+route, nil)
			req.SetPathValue("id", "sess-1")
			if route == "reopen" {
				h.handleReopenInterview(rec, req)
			} else {
				h.handleRotateToken(rec, req)
			}
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if len(store.ejected) != 1 || store.ejected[0] != "guest-1" {
				t.Fatalf("ejected=%v, want only the guest sent back to the waiting room", store.ejected)
			}
		})
	}
}

// textStrictTokenStore refuses what Postgres refuses as a text parameter.
type textStrictTokenStore struct{ admissionStore }

func (s *textStrictTokenStore) GetInterviewSessionByToken(ctx context.Context, token string) (*InterviewSession, error) {
	if !utf8.ValidString(token) || strings.ContainsRune(token, 0) {
		return nil, errors.New("SQLSTATE 22021")
	}
	return s.admissionStore.GetInterviewSessionByToken(ctx, token)
}

func TestGuestTokenRoutesAnswerUnstorableTokensWith404(t *testing.T) {
	h := NewHandler(&textStrictTokenStore{}, pageAuth{profile: &identitykit.Profile{ID: "guest-1", IsAnonymous: true}})
	for _, token := range []string{"ab\x00cd", "ab\xffcd"} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/api/interviews/token/x", nil)
		req.SetPathValue("token", token)
		h.handleGetInterviewByToken(rec, req)
		if rec.Code != http.StatusNotFound {
			t.Errorf("GET token %q status=%d, want 404", token, rec.Code)
		}
		rec = httptest.NewRecorder()
		req = httptest.NewRequest(http.MethodPost, "/api/interviews/token/x/join-request", strings.NewReader(`{}`))
		req.SetPathValue("token", token)
		h.handleJoinRequest(rec, req)
		if rec.Code != http.StatusNotFound {
			t.Errorf("join-request token %q status=%d, want 404", token, rec.Code)
		}
	}
}
