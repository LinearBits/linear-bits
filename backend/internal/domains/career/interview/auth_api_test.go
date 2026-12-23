package interview

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type authAPIStore struct {
	Store
	created       int
	lastPurpose   string
	updated       int
	lastPatch     InterviewPatch
	updateSession *InterviewSession
	existingCount int
}

func (s *authAPIStore) ListInterviewSessions(
	_ context.Context, _ string, archived bool, _, _ int,
) ([]InterviewSummary, int, error) {
	if s.existingCount > 0 && !archived {
		return make([]InterviewSummary, s.existingCount), s.existingCount, nil
	}
	return nil, 0, nil
}

func (s *authAPIStore) CreateInterviewSession(
	_ context.Context, _, title, purpose string,
) (*InterviewSession, error) {
	s.created++
	s.lastPurpose = purpose
	return &InterviewSession{ID: "session-1", Title: title, Purpose: purpose}, nil
}

func TestCreateInterviewSessionPurpose(t *testing.T) {
	cases := []struct {
		body        string
		wantStatus  int
		wantPurpose string
	}{
		{body: `{"title":"Practice"}`, wantStatus: http.StatusOK, wantPurpose: "interview"},
		{body: `{"title":"Study group","purpose":"study"}`, wantStatus: http.StatusOK, wantPurpose: "study"},
		{body: `{"title":"Unknown","purpose":"game"}`, wantStatus: http.StatusBadRequest},
	}
	for _, tc := range cases {
		store := &authAPIStore{}
		h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})
		rec := httptest.NewRecorder()
		h.handleCreateInterview(rec, httptest.NewRequest(http.MethodPost, "/api/interviews", strings.NewReader(tc.body)))
		if rec.Code != tc.wantStatus {
			t.Fatalf("body=%s status=%d want=%d response=%s", tc.body, rec.Code, tc.wantStatus, rec.Body.String())
		}
		if store.lastPurpose != tc.wantPurpose {
			t.Fatalf("body=%s purpose=%q want=%q", tc.body, store.lastPurpose, tc.wantPurpose)
		}
		if tc.wantPurpose != "" && !strings.Contains(rec.Body.String(), `"purpose":"`+tc.wantPurpose+`"`) {
			t.Fatalf("body=%s response missing purpose: %s", tc.body, rec.Body.String())
		}
	}
}

func TestCreateInterviewSessionBoardAllowance(t *testing.T) {
	freeBoards := 1
	proBoards := 50
	defs := map[string]entitlement.EntitlementDef{
		entitlementkit.MeterInterviewBoards: {
			Key: entitlementkit.MeterInterviewBoards, Kind: "meter", Unit: "board", ResetPeriod: "never", Active: true,
		},
	}
	rules := []entitlement.GrantRule{
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
			EntitlementKey: entitlementkit.MeterInterviewBoards, Amount: &freeBoards,
		},
		{
			SourceKind: entitlement.RuleSourcePlan, SourceID: "pro",
			EntitlementKey: entitlementkit.MeterInterviewBoards, Amount: &proBoards,
		},
	}
	engine := entitlement.NewMemoryEngine(nil, rules, defs)

	cases := []struct {
		name          string
		planID        string
		subStatus     string
		existingCount int
		wantStatus    int
		wantLimit     int
	}{
		{
			name:          "free user with 0 boards succeeds",
			planID:        "free",
			existingCount: 0,
			wantStatus:    http.StatusOK,
		},
		{
			name:          "free user with 1 board blocked",
			planID:        "free",
			existingCount: 1,
			wantStatus:    http.StatusPaymentRequired,
			wantLimit:     1,
		},
		{
			name:          "pro user with 1 board succeeds",
			planID:        "pro",
			subStatus:     "active",
			existingCount: 1,
			wantStatus:    http.StatusOK,
		},
		{
			name:          "pro user with 50 boards blocked",
			planID:        "pro",
			subStatus:     "active",
			existingCount: 50,
			wantStatus:    http.StatusPaymentRequired,
			wantLimit:     50,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &authAPIStore{existingCount: tc.existingCount}
			h := NewHandler(store, pageAuth{profile: &identitykit.Profile{
				ID: "owner-1", PlanID: tc.planID, SubscriptionStatus: tc.subStatus,
			}})
			WithEntitlementEngine(engine)(h)
			rec := httptest.NewRecorder()
			h.handleCreateInterview(rec, httptest.NewRequest(http.MethodPost, "/api/interviews", strings.NewReader(`{"title":"New Board"}`)))
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d; body = %s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if tc.wantStatus == http.StatusPaymentRequired {
				var body struct {
					Reason string `json:"reason"`
					Key    string `json:"key"`
					Limit  int    `json:"limit"`
				}
				if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
					t.Fatalf("unmarshal error body: %v", err)
				}
				if body.Reason != "usage_limit_reached" {
					t.Fatalf("reason = %q, want usage_limit_reached", body.Reason)
				}
				if body.Key != entitlementkit.MeterInterviewBoards {
					t.Fatalf("key = %q, want %q", body.Key, entitlementkit.MeterInterviewBoards)
				}
				if body.Limit != tc.wantLimit {
					t.Fatalf("limit = %d, want %d", body.Limit, tc.wantLimit)
				}
			}
		})
	}
}

func (s *authAPIStore) GetInterviewSessionByToken(context.Context, string) (*InterviewSession, error) {
	return nil, nil
}
func (s *authAPIStore) GetInterviewSession(context.Context, string) (*InterviewSession, error) {
	return nil, nil
}
func (s *authAPIStore) GetInterviewSessionByRoomCode(context.Context, string) (*InterviewSession, error) {
	return nil, nil
}
func (s *authAPIStore) GetInterviewSessionAccessByRoomCodeAny(context.Context, string) (*InterviewSession, error) {
	return nil, nil
}
func (s *authAPIStore) DeleteInterviewSession(context.Context, string, string) (bool, error) {
	return false, nil
}
func (s *authAPIStore) EndInterviewSession(context.Context, string, string) (*InterviewSession, bool, error) {
	return nil, false, nil
}
func (s *authAPIStore) ReopenInterviewSession(context.Context, string, string) (*InterviewSession, bool, error) {
	return nil, false, nil
}
func (s *authAPIStore) RotateInterviewToken(context.Context, string, string) (*InterviewSession, bool, error) {
	return nil, false, nil
}
func (s *authAPIStore) ListParticipants(context.Context, string) ([]InterviewParticipant, error) {
	return nil, nil
}
func (s *authAPIStore) UpsertJoinRequest(context.Context, string, string, string) (*InterviewParticipant, error) {
	return nil, nil
}
func (s *authAPIStore) GetParticipant(context.Context, string, string) (*InterviewParticipant, error) {
	return nil, nil
}
func (s *authAPIStore) UpdateParticipantAdmission(context.Context, string, string, string) (*InterviewParticipant, bool, error) {
	return nil, false, nil
}

func (s *authAPIStore) UpdateInterviewSession(
	_ context.Context, _, _ string, patch InterviewPatch,
) (*InterviewSession, bool, error) {
	s.updated++
	s.lastPatch = patch
	if s.updateSession != nil {
		return s.updateSession, true, nil
	}
	return &InterviewSession{ID: "session-1"}, true, nil
}

func TestInterviewMutatingRoutesRejectAnonymous(t *testing.T) {
	store := &authAPIStore{}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}})

	cases := []struct {
		name string
		call func() *httptest.ResponseRecorder
	}{
		{
			name: "list",
			call: func() *httptest.ResponseRecorder {
				rec := httptest.NewRecorder()
				h.handleListInterviews(rec, httptest.NewRequest(http.MethodGet, "/api/interviews", nil))
				return rec
			},
		},
		{
			name: "create",
			call: func() *httptest.ResponseRecorder {
				rec := httptest.NewRecorder()
				h.handleCreateInterview(rec, httptest.NewRequest(
					http.MethodPost, "/api/interviews", strings.NewReader(`{"title":"x"}`),
				))
				return rec
			},
		},
		{
			name: "update",
			call: func() *httptest.ResponseRecorder {
				rec := httptest.NewRecorder()
				req := httptest.NewRequest(
					http.MethodPatch, "/api/interviews/session-1",
					strings.NewReader(`{"title":"x"}`),
				)
				req.SetPathValue("id", "session-1")
				h.handleUpdateInterview(rec, req)
				return rec
			},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := tc.call()
			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status=%d want 401 body=%s", rec.Code, rec.Body.String())
			}
		})
	}
	if store.created != 0 || store.updated != 0 {
		t.Fatalf("anonymous caller reached the store: created=%d updated=%d",
			store.created, store.updated)
	}
}

func TestUpdateInterviewRejectsInvalidRoomCode(t *testing.T) {
	store := &authAPIStore{}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(
		http.MethodPatch, "/api/interviews/session-1",
		strings.NewReader(`{"roomCode":"ab"}`),
	)
	req.SetPathValue("id", "session-1")
	h.handleUpdateInterview(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want 400 body=%s", rec.Code, rec.Body.String())
	}
	if store.updated != 0 {
		t.Fatal("invalid roomCode reached the store")
	}
}

func TestUpdateInterviewClearsEmptyRoomCode(t *testing.T) {
	store := &authAPIStore{}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(
		http.MethodPatch, "/api/interviews/session-1",
		strings.NewReader(`{"roomCode":"   "}`),
	)
	req.SetPathValue("id", "session-1")
	h.handleUpdateInterview(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rec.Code, rec.Body.String())
	}
	if store.lastPatch.RoomCode == nil || *store.lastPatch.RoomCode != "" {
		t.Fatalf("want empty roomCode clear, got %+v", store.lastPatch.RoomCode)
	}
}

func TestUpdateInterviewMinimalReturnOmitsSessionBody(t *testing.T) {
	store := &authAPIStore{updateSession: &InterviewSession{
		ID: "session-1", Notes: "secret notes", Canvas: []byte(`{"big":"board"}`),
	}}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner"}})

	for _, tc := range []struct {
		target   string
		wantFull bool
	}{
		{"/api/interviews/session-1?return=minimal", false},
		{"/api/interviews/session-1", true},
	} {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, tc.target, strings.NewReader(`{"notes":"x"}`))
		req.SetPathValue("id", "session-1")
		h.handleUpdateInterview(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status=%d body=%s", tc.target, rec.Code, rec.Body.String())
		}
		body := rec.Body.String()
		if got := strings.Contains(body, "secret notes"); got != tc.wantFull {
			t.Fatalf("%s: full body=%v want %v: %s", tc.target, got, tc.wantFull, body)
		}
		if !strings.Contains(body, `"updatedAt"`) || !strings.Contains(body, `"id":"session-1"`) {
			t.Fatalf("%s: missing id/updatedAt: %s", tc.target, body)
		}
	}
}

type reopenLimitStore struct {
	authAPIStore
	session  *InterviewSession
	reopened int
}

func (s *reopenLimitStore) GetInterviewSession(context.Context, string) (*InterviewSession, error) {
	return s.session, nil
}

func (s *reopenLimitStore) ReopenInterviewSession(context.Context, string, string) (*InterviewSession, bool, error) {
	s.reopened++
	reopened := *s.session
	reopened.Status = "active"
	return &reopened, true, nil
}

func TestReopenInterviewChargesTheBoardAllowance(t *testing.T) {
	freeBoards := 1
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
		EntitlementKey: entitlementkit.MeterInterviewBoards, Amount: &freeBoards,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.MeterInterviewBoards: {
			Key: entitlementkit.MeterInterviewBoards, Kind: "meter", Unit: "board", ResetPeriod: "never", Active: true,
		},
	})
	owner := "owner-1"
	personal := "PERSONALROOM1"
	for _, tc := range []struct {
		name       string
		status     string
		roomCode   *string
		wantStatus int
	}{
		{name: "ended board at the limit", status: "ended", wantStatus: http.StatusPaymentRequired},
		{name: "ended personal room also needs a slot", status: "ended", roomCode: &personal, wantStatus: http.StatusPaymentRequired},
		{name: "already active board", status: "active", wantStatus: http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &reopenLimitStore{
				authAPIStore: authAPIStore{existingCount: 1},
				session: &InterviewSession{
					ID: "session-1", OwnerProfileID: &owner, Status: tc.status, RoomCode: tc.roomCode,
				},
			}
			h := NewHandler(store, pageAuth{profile: &identitykit.Profile{
				ID: owner, PlanID: "free", PersonalRoomCode: personal,
			}})
			WithEntitlementEngine(engine)(h)
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/api/interviews/session-1/reopen", nil)
			req.SetPathValue("id", "session-1")
			h.handleReopenInterview(rec, req)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status=%d want %d body=%s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if wantReopened := tc.wantStatus == http.StatusOK; (store.reopened == 1) != wantReopened {
				t.Fatalf("reopened=%d want reopened=%v", store.reopened, wantReopened)
			}
		})
	}
}

type viewAsAuth struct {
	pageAuth
	impersonating bool
}

func (a viewAsAuth) IsImpersonating(context.Context) bool { return a.impersonating }

// The guest token is the invite: whoever holds it can take a guest seat in the
// live room. A view-as session must read the board without it, while the owner
// still sees the link they share.
func TestGetInterviewWithholdsGuestTokenWhileImpersonating(t *testing.T) {
	owner := "owner-1"
	for _, tc := range []struct {
		name          string
		impersonating bool
		wantToken     string
	}{
		{name: "owner", impersonating: false, wantToken: "invite"},
		{name: "view-as", impersonating: true, wantToken: ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			session := &InterviewSession{
				ID: "sess-1", OwnerProfileID: &owner, GuestToken: "invite", GuestLinkEnabled: true, Status: "active",
			}
			store := &admissionStore{session: session}
			h := NewHandler(store, viewAsAuth{
				pageAuth: pageAuth{profile: &identitykit.Profile{ID: owner}}, impersonating: tc.impersonating,
			})
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, "/api/interviews/sess-1", nil)
			req.SetPathValue("id", "sess-1")
			h.handleGetInterview(rec, req)
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			var body InterviewSession
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if body.GuestToken != tc.wantToken || !body.GuestLinkEnabled {
				t.Fatalf("guestToken=%q guestLinkEnabled=%v, want %q true", body.GuestToken, body.GuestLinkEnabled, tc.wantToken)
			}
			if session.GuestToken != "invite" {
				t.Fatal("redaction mutated the stored session")
			}
		})
	}
}

type versionedUpdateStore struct {
	authAPIStore
	current *InterviewSession
}

func (s *versionedUpdateStore) GetInterviewSession(context.Context, string) (*InterviewSession, error) {
	return s.current, nil
}

func (s *versionedUpdateStore) UpdateInterviewSession(
	_ context.Context, _, _ string, patch InterviewPatch,
) (*InterviewSession, bool, error) {
	s.lastPatch = patch
	if s.current == nil || (patch.ExpectedUpdatedAt != nil && !patch.ExpectedUpdatedAt.Equal(s.current.UpdatedAt)) {
		return nil, false, nil
	}
	return s.current, true, nil
}

// A tab or device holding an older copy of the session is refused with 409 and
// the current updatedAt instead of overwriting newer notes and scores; an
// unversioned PATCH (older clients) still lands.
func TestUpdateInterviewRefusesStaleVersion(t *testing.T) {
	owner := "owner"
	current := time.Date(2026, 11, 3, 10, 0, 0, 123456000, time.UTC)
	store := &versionedUpdateStore{current: &InterviewSession{
		ID: "session-1", OwnerProfileID: &owner, Status: "active", UpdatedAt: current,
	}}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	send := func(body string) (int, map[string]any) {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, "/api/interviews/session-1?return=minimal", strings.NewReader(body))
		req.SetPathValue("id", "session-1")
		h.handleUpdateInterview(rec, req)
		var out map[string]any
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return rec.Code, out
	}

	code, body := send(`{"notes":"stale","expectedUpdatedAt":"2026-11-03T09:59:00Z"}`)
	if code != http.StatusConflict || body["error"] != interviewChangedError ||
		body["updatedAt"] != "2026-11-03T10:00:00.123456Z" {
		t.Fatalf("stale write: status %d body %v, want 409 with the current updatedAt", code, body)
	}
	if code, _ := send(`{"notes":"fresh","expectedUpdatedAt":"2026-11-03T10:00:00.123456Z"}`); code != http.StatusOK ||
		store.lastPatch.ExpectedUpdatedAt == nil || !store.lastPatch.ExpectedUpdatedAt.Equal(current) {
		t.Fatalf("current-version write: status %d guard %v", code, store.lastPatch.ExpectedUpdatedAt)
	}
	if code, _ := send(`{"notes":"legacy"}`); code != http.StatusOK || store.lastPatch.ExpectedUpdatedAt != nil {
		t.Fatalf("unversioned write: status %d guard %v, want 200 with no guard", code, store.lastPatch.ExpectedUpdatedAt)
	}
	if code, _ := send(`{"notes":"x","expectedUpdatedAt":"yesterday"}`); code != http.StatusBadRequest {
		t.Fatalf("malformed expectedUpdatedAt: status %d, want 400", code)
	}
	if code, _ := send(`{"expectedUpdatedAt":"2026-11-03T10:00:00.123456Z"}`); code != http.StatusBadRequest {
		t.Fatalf("guard without fields: status %d, want 400", code)
	}
	store.current = nil
	if code, _ := send(`{"notes":"x","expectedUpdatedAt":"2026-11-03T10:00:00Z"}`); code != http.StatusNotFound {
		t.Fatalf("missing session: status %d, want 404", code)
	}
}

// accessReadStore serves the write path's checks from the access columns and
// counts any full-row read, which carries the board.
type accessReadStore struct {
	versionedUpdateStore
	fullReads int
}

func (s *accessReadStore) GetInterviewSession(ctx context.Context, id string) (*InterviewSession, error) {
	s.fullReads++
	return s.versionedUpdateStore.GetInterviewSession(ctx, id)
}

func (s *accessReadStore) GetInterviewSessionAccess(context.Context, string) (*InterviewSession, error) {
	return s.current, nil
}

// A canvas autosave re-read the whole row (board up to 2 MiB) for its ended
// check and had the UPDATE send the board back even when the client asked for
// only the new version. Both now touch the access columns alone.
func TestCanvasAutosaveReadsAndReturnsOnlyAccessColumns(t *testing.T) {
	owner := "owner"
	current := time.Date(2026, 11, 3, 10, 0, 0, 0, time.UTC)
	store := &accessReadStore{versionedUpdateStore: versionedUpdateStore{current: &InterviewSession{
		ID: "session-1", OwnerProfileID: &owner, Status: "active", UpdatedAt: current,
	}}}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: owner}})
	send := func(target, body string) int {
		t.Helper()
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPatch, target, strings.NewReader(body))
		req.SetPathValue("id", "session-1")
		h.handleUpdateInterview(rec, req)
		return rec.Code
	}
	if code := send("/api/interviews/session-1?return=minimal", `{"canvas":{"nodes":[]}}`); code != http.StatusOK ||
		!store.lastPatch.AccessOnly {
		t.Fatalf("minimal autosave: status %d accessOnly %v", code, store.lastPatch.AccessOnly)
	}
	if code := send("/api/interviews/session-1", `{"canvas":{"nodes":[]}}`); code != http.StatusOK ||
		store.lastPatch.AccessOnly {
		t.Fatalf("full PATCH: status %d accessOnly %v, want the whole row back", code, store.lastPatch.AccessOnly)
	}
	// A stale version still answers the 409 with the current updatedAt.
	if code := send("/api/interviews/session-1?return=minimal",
		`{"canvas":{},"expectedUpdatedAt":"2026-11-03T09:00:00Z"}`); code != http.StatusConflict {
		t.Fatalf("stale autosave: status %d, want 409", code)
	}
	store.current.Status = "ended"
	if code := send("/api/interviews/session-1?return=minimal", `{"canvas":{}}`); code != http.StatusConflict {
		t.Fatalf("ended board autosave: status %d, want 409", code)
	}
	if store.fullReads != 0 {
		t.Fatalf("write path read the full row %d times", store.fullReads)
	}
}

// lockedSlotStore is a store whose locked write finds the slot already taken:
// a parallel create won it after the handler's own count saw room.
type lockedSlotStore struct {
	*authAPIStore
	current *InterviewSession
	limits  []int
}

func (s *lockedSlotStore) GetInterviewSession(_ context.Context, id string) (*InterviewSession, error) {
	if s.current != nil && s.current.ID == id {
		return s.current, nil
	}
	return nil, nil
}

func (s *lockedSlotStore) CreateInterviewSessionWithinLimit(
	_ context.Context, _, _, _ string, limit int,
) (*InterviewSession, error) {
	s.limits = append(s.limits, limit)
	return nil, ErrBoardLimitReached
}

func (s *lockedSlotStore) ReopenInterviewSessionWithinLimit(
	context.Context, string, string, int,
) (*InterviewSession, bool, error) {
	return nil, false, ErrBoardLimitReached
}

func (s *lockedSlotStore) ApproveParticipantWithinLimit(
	context.Context, string, string, int,
) (*InterviewParticipant, bool, error) {
	return nil, false, ErrGuestLimitReached
}

// The count before the write is only a fast refusal; the write re-checks the
// cap under the owner's lock, and losing that race is the same usage-limit 402,
// never a board past the cap or a 500.
func TestCreateInterviewRechecksTheBoardCapInTheWrite(t *testing.T) {
	freeBoards := 1
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
		EntitlementKey: entitlementkit.MeterInterviewBoards, Amount: &freeBoards,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.MeterInterviewBoards: {
			Key: entitlementkit.MeterInterviewBoards, Kind: "meter", Unit: "board", ResetPeriod: "never", Active: true,
		},
	})
	store := &lockedSlotStore{authAPIStore: &authAPIStore{}}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{ID: "owner-1", PlanID: "free"}})
	WithEntitlementEngine(engine)(h)
	rec := httptest.NewRecorder()
	h.handleCreateInterview(rec, httptest.NewRequest(http.MethodPost, "/api/interviews", strings.NewReader(`{"title":"Race"}`)))
	var body struct {
		Reason    string `json:"reason"`
		Limit     int    `json:"limit"`
		Remaining int    `json:"remaining"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusPaymentRequired || body.Reason != "usage_limit_reached" || body.Limit != 1 || body.Remaining != 0 {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if store.created != 0 || len(store.limits) != 1 || store.limits[0] != freeBoards {
		t.Fatalf("created=%d locked limits=%v, want one locked write at the plan cap", store.created, store.limits)
	}
}

func TestBindingAnExistingLiveBoardDoesNotConsumeAnotherSlot(t *testing.T) {
	freeBoards := 1
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: "free",
		EntitlementKey: entitlementkit.MeterInterviewBoards, Amount: &freeBoards,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.MeterInterviewBoards: {
			Key: entitlementkit.MeterInterviewBoards, Kind: "meter", Unit: "board", ResetPeriod: "never", Active: true,
		},
	})
	owner, personal := "owner-1", "PERSONAL01"
	store := &lockedSlotStore{
		authAPIStore: &authAPIStore{existingCount: 1},
		current: &InterviewSession{
			ID: "sess-personal", OwnerProfileID: &owner, RoomCode: &personal, Status: "active",
		},
	}
	h := NewHandler(store, pageAuth{profile: &identitykit.Profile{
		ID: owner, PlanID: "free", PersonalRoomCode: personal,
	}})
	WithEntitlementEngine(engine)(h)

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPatch, "/api/interviews/sess-personal", strings.NewReader(`{"roomCode":""}`))
	req.SetPathValue("id", "sess-personal")
	h.handleUpdateInterview(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s, want 200 changing the room for an already-counted live board", rec.Code, rec.Body.String())
	}
	if len(store.limits) != 0 || store.lastPatch.RoomCode == nil || *store.lastPatch.RoomCode != "" {
		t.Fatalf("locked limits=%v room=%v, want a room clear without a new slot", store.limits, store.lastPatch.RoomCode)
	}
}
