package learning

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type problemVerificationTestStore struct {
	coachingTestStore
	record problemVerificationRecord
	writes []problemVerificationRequest
	audits []memoryRoomAuditContext
}

func (s *problemVerificationTestStore) ListVerifiedProblems(context.Context) ([]publicProblemVerification, error) {
	if !s.record.Verified {
		return []publicProblemVerification{}, nil
	}
	return []publicProblemVerification{{ItemID: s.record.ItemID, VerifiedAt: *s.record.VerifiedAt}}, nil
}

func (s *problemVerificationTestStore) ProblemVerification(_ context.Context, itemID string) (problemVerificationRecord, error) {
	if s.record.ItemID != itemID {
		return problemVerificationRecord{ItemID: itemID}, nil
	}
	return s.record, nil
}

func (s *problemVerificationTestStore) SaveProblemVerification(
	_ context.Context, itemID string, req problemVerificationRequest, audit memoryRoomAuditContext,
) (problemVerificationRecord, error) {
	if s.record.Version != req.ExpectedVersion {
		return problemVerificationRecord{}, errProblemVerificationConflict
	}
	s.writes = append(s.writes, req)
	s.audits = append(s.audits, audit)
	at := "2026-10-29T12:00:00Z"
	by := audit.ActorEmail
	s.record = problemVerificationRecord{
		ItemID: itemID, Verified: *req.Verified, Note: req.Note,
		VerifiedAt: &at, VerifiedBy: &by, Version: s.record.Version + 1,
	}
	return s.record, nil
}

func problemVerificationStaff(level string) *identitykit.Profile {
	return &identitykit.Profile{
		ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleContent: level},
	}
}

func problemVerificationMux(store *problemVerificationTestStore, viewer *identitykit.Profile) *http.ServeMux {
	h := NewHandler(store, coachingTestAuth{profile: viewer})
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestProblemVerificationWriteNeedsContentManage(t *testing.T) {
	path := "/api/admin/problems/two-sum/verification"
	body := map[string]any{"verified": true, "expectedVersion": 0}
	for name, viewer := range map[string]*identitykit.Profile{
		"learner":       {ID: "22222222-2222-4222-8222-222222222222", Email: "learner@example.com"},
		"view only":     problemVerificationStaff(identitykit.GrantView),
		"ungranted":     {ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin},
		"legacy editor": {ID: "33333333-3333-4333-8333-333333333333", Email: "editor@linearbits.com", AdminRole: identitykit.RoleEditor},
	} {
		store := &problemVerificationTestStore{}
		if got := serveSceneAdminJSON(problemVerificationMux(store, viewer), http.MethodPut, path, body); got.Code != http.StatusForbidden {
			t.Fatalf("%s write status=%d", name, got.Code)
		}
		if len(store.writes) != 0 {
			t.Fatalf("%s wrote %d rows", name, len(store.writes))
		}
	}
	viewOnly := &problemVerificationTestStore{}
	if got := serveSceneAdmin(problemVerificationMux(viewOnly, problemVerificationStaff(identitykit.GrantView)), http.MethodGet, path); got.Code != http.StatusOK {
		t.Fatalf("view-only staff read status=%d", got.Code)
	}
}

func TestProblemVerificationStaffReadNeedsContentView(t *testing.T) {
	path := "/api/admin/problems/two-sum/verification"
	for name, viewer := range map[string]*identitykit.Profile{
		"learner":       {ID: "22222222-2222-4222-8222-222222222222", Email: "learner@example.com"},
		"ungranted":     {ID: "11111111-1111-4111-8111-111111111111", Email: "staff@linearbits.com", AdminRole: identitykit.RoleAdmin},
		"legacy editor": {ID: "33333333-3333-4333-8333-333333333333", Email: "editor@linearbits.com", AdminRole: identitykit.RoleEditor},
	} {
		store := &problemVerificationTestStore{record: problemVerificationRecord{ItemID: "two-sum", Note: "staff only"}}
		got := serveSceneAdmin(problemVerificationMux(store, viewer), http.MethodGet, path)
		if got.Code != http.StatusForbidden {
			t.Fatalf("%s read status=%d body=%s", name, got.Code, got.Body.String())
		}
	}
}

func TestProblemVerificationRoundTripsThroughPublicMirror(t *testing.T) {
	store := &problemVerificationTestStore{}
	mux := problemVerificationMux(store, problemVerificationStaff(identitykit.GrantManage))
	path := "/api/admin/problems/two-sum/verification"

	saved := serveSceneAdminJSON(mux, http.MethodPut, path, map[string]any{
		"verified": true, "note": "  statement, tests and art checked  ", "expectedVersion": 0,
	})
	if saved.Code != http.StatusOK || saved.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatalf("verify status=%d cache=%q body=%s", saved.Code, saved.Header().Get("Cache-Control"), saved.Body.String())
	}
	if got := store.writes[0].Note; got != "statement, tests and art checked" {
		t.Fatalf("note=%q, want trimmed", got)
	}
	if store.audits[0].ActorEmail != "staff@linearbits.com" || store.audits[0].RequestID != "scene-admin-request" {
		t.Fatalf("audit=%+v", store.audits[0])
	}

	public := serveSceneAdmin(mux, http.MethodGet, "/api/problem-verifications")
	if public.Code != http.StatusOK || public.Header().Get("Cache-Control") != "public, max-age=0, s-maxage=60" {
		t.Fatalf("public status=%d cache=%q", public.Code, public.Header().Get("Cache-Control"))
	}
	var mirror struct {
		Verifications []map[string]any `json:"verifications"`
	}
	if err := json.Unmarshal(public.Body.Bytes(), &mirror); err != nil {
		t.Fatal(err)
	}
	if len(mirror.Verifications) != 1 || mirror.Verifications[0]["itemId"] != "two-sum" {
		t.Fatalf("mirror=%v", mirror.Verifications)
	}
	if _, leaked := mirror.Verifications[0]["note"]; leaked {
		t.Fatalf("public mirror leaked the staff note: %v", mirror.Verifications[0])
	}

	stale := serveSceneAdminJSON(mux, http.MethodPut, path, map[string]any{"verified": false, "expectedVersion": 0})
	if stale.Code != http.StatusConflict {
		t.Fatalf("stale write status=%d", stale.Code)
	}
}

func TestProblemVerificationRejectsMalformedWrites(t *testing.T) {
	store := &problemVerificationTestStore{}
	mux := problemVerificationMux(store, problemVerificationStaff(identitykit.GrantManage))
	long := make([]byte, maxProblemVerificationNote+1)
	for i := range long {
		long[i] = 'a'
	}
	for name, tc := range map[string]struct {
		path string
		body any
	}{
		"missing verified": {"/api/admin/problems/two-sum/verification", map[string]any{"expectedVersion": 0}},
		"unknown field":    {"/api/admin/problems/two-sum/verification", map[string]any{"verified": true, "admin": true}},
		"long note":        {"/api/admin/problems/two-sum/verification", map[string]any{"verified": true, "note": string(long)}},
		"negative version": {"/api/admin/problems/two-sum/verification", map[string]any{"verified": true, "expectedVersion": -1}},
		"bad item id":      {"/api/admin/problems/..%2Fx/verification", map[string]any{"verified": true}},
	} {
		if got := serveSceneAdminJSON(mux, http.MethodPut, tc.path, tc.body); got.Code != http.StatusBadRequest {
			t.Fatalf("%s status=%d body=%s", name, got.Code, got.Body.String())
		}
	}
	if len(store.writes) != 0 {
		t.Fatalf("malformed writes reached the store: %d", len(store.writes))
	}
}
