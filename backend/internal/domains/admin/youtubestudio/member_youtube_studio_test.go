package youtubestudio

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memberStudioFake struct {
	records map[string]map[string]memberYouTubeRecord
}

func memberProProfile(id string) *identitykit.Profile {
	return &identitykit.Profile{ID: id, PlanID: "pro", SubscriptionStatus: "active"}
}

func memberStudioEngine() *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil,
		[]entitlement.GrantRule{{SourceKind: "plan", SourceID: "pro", EntitlementKey: entitlementkit.FlagVideoCreatives}},
		map[string]entitlement.EntitlementDef{
			entitlementkit.FlagVideoCreatives: {Key: entitlementkit.FlagVideoCreatives, Kind: "flag", Active: true},
		})
}

func (s *memberStudioFake) List(_ context.Context, owner string) ([]memberYouTubeRecord, error) {
	out := []memberYouTubeRecord{}
	for _, record := range s.records[owner] {
		out = append(out, record)
	}
	return out, nil
}

func (s *memberStudioFake) Put(_ context.Context, owner, id string, script json.RawMessage, revision int64) (int64, error) {
	if s.records[owner] == nil {
		s.records[owner] = map[string]memberYouTubeRecord{}
	}
	current := s.records[owner][id]
	if current.Revision != revision {
		return 0, errMemberScriptConflict
	}
	next := revision + 1
	s.records[owner][id] = memberYouTubeRecord{Script: script, Revision: next}
	return next, nil
}

func (s *memberStudioFake) Delete(_ context.Context, owner, id string, revision int64) error {
	if s.records[owner][id].Revision != revision {
		return errMemberScriptConflict
	}
	delete(s.records[owner], id)
	return nil
}

func memberStudioRequest(t *testing.T, store memberYouTubeStorage, auth bookAuth, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	h := NewHandler(nil, nil, auth, WithEntitlementEngine(memberStudioEngine()))
	h.memberYouTubeStore = store
	mux := http.NewServeMux()
	h.registerMemberYouTubeStudioRoutes(mux)
	response := httptest.NewRecorder()
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	if auth.profile != nil {
		request.Header.Set("X-LinearBits-Studio-Account", auth.profile.ID)
	}
	mux.ServeHTTP(response, request)
	return response
}

func TestMemberYouTubeStudioIsAccountOwned(t *testing.T) {
	store := &memberStudioFake{records: map[string]map[string]memberYouTubeRecord{}}
	alice := bookAuth{profile: memberProProfile("alice")}
	bob := bookAuth{profile: memberProProfile("bob")}
	script := `{"id":"draft-one","title":"My idea","activeVersionId":"draft-one:v1","versions":[{"id":"draft-one:v1","transcript":"Start here"}]}`
	body := `{"revision":0,"script":` + script + `}`

	for _, auth := range []bookAuth{{}, {profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}}} {
		if got := memberStudioRequest(t, store, auth, http.MethodGet, "/api/studio/youtube/scripts", ""); got.Code != http.StatusUnauthorized {
			t.Fatalf("unsigned request returned %d", got.Code)
		}
	}
	if got := memberStudioRequest(t, store, bookAuth{profile: memberProProfile("alice"), impersonating: true}, http.MethodPut, "/api/studio/youtube/scripts/draft-one", body); got.Code != http.StatusForbidden {
		t.Fatalf("impersonating write returned %d", got.Code)
	}
	if got := memberStudioRequest(t, store, alice, http.MethodPut, "/api/studio/youtube/scripts/draft-one", body); got.Code != http.StatusOK {
		t.Fatalf("Alice save returned %d: %s", got.Code, got.Body.String())
	}
	if got := memberStudioRequest(t, store, bob, http.MethodGet, "/api/studio/youtube/scripts", ""); got.Code != http.StatusOK || strings.Contains(got.Body.String(), "My idea") {
		t.Fatalf("Bob could read Alice's script: %d %s", got.Code, got.Body.String())
	}
	if got := memberStudioRequest(t, store, alice, http.MethodGet, "/api/studio/youtube/scripts", ""); got.Code != http.StatusOK || !strings.Contains(got.Body.String(), "My idea") {
		t.Fatalf("Alice could not read her script: %d %s", got.Code, got.Body.String())
	}
	if got := memberStudioRequest(t, store, alice, http.MethodPut, "/api/studio/youtube/scripts/draft-one", body); got.Code != http.StatusConflict {
		t.Fatalf("stale revision returned %d", got.Code)
	}
	if got := memberStudioRequest(t, store, alice, http.MethodDelete, "/api/studio/youtube/scripts/draft-one", `{"revision":1}`); got.Code != http.StatusNoContent {
		t.Fatalf("delete returned %d: %s", got.Code, got.Body.String())
	}
}

func TestMemberYouTubeStudioRejectsInvalidScript(t *testing.T) {
	store := &memberStudioFake{records: map[string]map[string]memberYouTubeRecord{}}
	auth := bookAuth{profile: memberProProfile("alice")}
	for _, body := range []string{
		`{"revision":0,"script":{"id":"other","title":"Wrong id","activeVersionId":"v1","versions":[{"id":"v1","transcript":"Text"}]}}`,
		`{"revision":0,"script":{"id":"draft-one","title":"","activeVersionId":"v1","versions":[{"id":"v1","transcript":"Text"}]}}`,
		`{"revision":0,"script":{"id":"draft-one","title":"Missing version","activeVersionId":"v2","versions":[{"id":"v1","transcript":"Text"}]}}`,
	} {
		if got := memberStudioRequest(t, store, auth, http.MethodPut, "/api/studio/youtube/scripts/draft-one", body); got.Code != http.StatusBadRequest {
			t.Fatalf("invalid script returned %d: %s", got.Code, body)
		}
	}
}

func TestMemberYouTubeStudioRequiresPro(t *testing.T) {
	store := &memberStudioFake{records: map[string]map[string]memberYouTubeRecord{}}
	free := bookAuth{profile: &identitykit.Profile{ID: "free", PlanID: "free"}}
	if got := memberStudioRequest(t, store, free, http.MethodPut, "/api/studio/youtube/scripts/draft-one", ""); got.Code != http.StatusPaymentRequired {
		t.Fatalf("PUT returned %d, want Pro gate", got.Code)
	}
	for _, role := range []string{identitykit.RoleSupport, identitykit.RoleEditor} {
		staffWithoutPro := bookAuth{profile: &identitykit.Profile{ID: "staff-" + role, PlanID: "free", AdminRole: role}}
		if got := memberStudioRequest(t, store, staffWithoutPro, http.MethodPut, "/api/studio/youtube/scripts/draft-one", ""); got.Code != http.StatusPaymentRequired {
			t.Fatalf("role %s on free plan returned %d, want 402", role, got.Code)
		}
	}
	fullAdmin := bookAuth{profile: &identitykit.Profile{ID: "admin-1", PlanID: "free", AdminRole: identitykit.RoleAdmin}}
	if got := memberStudioRequest(t, store, fullAdmin, http.MethodGet, "/api/studio/youtube/scripts", ""); got.Code != http.StatusOK {
		t.Fatalf("full admin returned %d, want 200", got.Code)
	}
	owner := bookAuth{profile: &identitykit.Profile{ID: "owner-1", PlanID: "free", AdminRole: identitykit.RoleOwner}}
	if got := memberStudioRequest(t, store, owner, http.MethodGet, "/api/studio/youtube/scripts", ""); got.Code != http.StatusOK {
		t.Fatalf("platform owner returned %d, want 200", got.Code)
	}
}

func TestMemberYouTubeAIRequiresPro(t *testing.T) {
	store := &memberStudioFake{records: map[string]map[string]memberYouTubeRecord{}}
	free := bookAuth{profile: &identitykit.Profile{ID: "free", PlanID: "free"}}
	for _, route := range []struct{ method, path string }{
		{http.MethodGet, "/api/studio/youtube/ai/status"},
		{http.MethodPost, "/api/studio/youtube/ai/config"},
		{http.MethodPost, "/api/studio/youtube/ai/generate"},
	} {
		if got := memberStudioRequest(t, store, free, route.method, route.path, `{}`); got.Code != http.StatusPaymentRequired {
			t.Fatalf("%s %s returned %d", route.method, route.path, got.Code)
		}
	}
}

func TestMemberYouTubeStudioRejectsAccountSwitch(t *testing.T) {
	store := &memberStudioFake{records: map[string]map[string]memberYouTubeRecord{}}
	auth := bookAuth{profile: memberProProfile("bob")}
	h := NewHandler(nil, nil, auth, WithEntitlementEngine(memberStudioEngine()))
	h.memberYouTubeStore = store
	mux := http.NewServeMux()
	h.registerMemberYouTubeStudioRoutes(mux)
	request := httptest.NewRequest(http.MethodPut, "/api/studio/youtube/scripts/draft-one", strings.NewReader(`{"revision":0,"script":{"id":"draft-one","title":"Alice draft","activeVersionId":"v1","versions":[{"id":"v1","transcript":"Private text"}]}}`))
	request.Header.Set("X-LinearBits-Studio-Account", "alice")
	response := httptest.NewRecorder()
	mux.ServeHTTP(response, request)
	if response.Code != http.StatusConflict || len(store.records) != 0 {
		t.Fatalf("account switch wrote a script: %d", response.Code)
	}
}

func TestMemberYouTubeStudioAllowsLegacyClientWithoutAccountHeader(t *testing.T) {
	store := &memberStudioFake{records: map[string]map[string]memberYouTubeRecord{}}
	auth := bookAuth{profile: memberProProfile("alice")}
	h := NewHandler(nil, nil, auth, WithEntitlementEngine(memberStudioEngine()))
	h.memberYouTubeStore = store
	mux := http.NewServeMux()
	h.registerMemberYouTubeStudioRoutes(mux)
	response := httptest.NewRecorder()
	mux.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/studio/youtube/scripts", nil))
	if response.Code != http.StatusOK {
		t.Fatalf("legacy client read status = %d, want %d", response.Code, http.StatusOK)
	}
}

type memberStudioFullFake struct{ memberStudioFake }

func (*memberStudioFullFake) Put(context.Context, string, string, json.RawMessage, int64) (int64, error) {
	return 0, errMemberScriptLimit
}

// A create at the per-account cap answered 409 "changed in another session",
// so the studio reloaded forever instead of saying the account was full.
func TestMemberYouTubeStudioCapIsNotAConflict(t *testing.T) {
	store := &memberStudioFullFake{memberStudioFake{records: map[string]map[string]memberYouTubeRecord{}}}
	alice := bookAuth{profile: memberProProfile("alice")}
	body := `{"revision":0,"script":{"id":"draft-one","title":"My idea","activeVersionId":"draft-one:v1","versions":[{"id":"draft-one:v1","transcript":"Start here"}]}}`
	got := memberStudioRequest(t, store, alice, http.MethodPut, "/api/studio/youtube/scripts/draft-one", body)
	if got.Code != http.StatusUnprocessableEntity || !strings.Contains(got.Body.String(), "limit reached") {
		t.Fatalf("create at the cap status=%d body=%s, want 422 limit reached", got.Code, got.Body.String())
	}
}

func TestMemberScriptTooLargeIsNotCalledInvalid(t *testing.T) {
	h := &Handler{auth: bookAuth{profile: &identitykit.Profile{ID: "p1", AdminRole: "owner"}}, memberYouTubeStore: memberYouTubeDB{}}
	for _, size := range []int{maxMemberScriptBytes + 100, maxMemberScriptBytes + 8192} {
		body := `{"revision":0,"script":"` + strings.Repeat("a", size) + `"}`
		req := httptest.NewRequest(http.MethodPut, "/api/studio/youtube/scripts/s1", strings.NewReader(body))
		req.SetPathValue("id", "s1")
		rec := httptest.NewRecorder()
		h.handleMemberYouTubeScript(rec, req)
		if rec.Code != http.StatusRequestEntityTooLarge {
			t.Fatalf("size %d: status = %d %s, want 413", size, rec.Code, rec.Body.String())
		}
	}
}
