package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestImpersonationSecretsPath(t *testing.T) {
	t.Parallel()
	blocked := []string{
		"/api/jobs/private-workspace",
		"/api/jobs/private-workspace/access",
		"/api/jobs/private-workspace/files/document",
		"/api/calendly/connections",
		"/api/calendly/connections/google/calendars",
		"/api/integrations/storage/google_drive",
		"/api/integrations/storage/google_drive/oauth/callback",
		"/api/billing/me",
		"/api/billing/usage",
		"/api/billing/purchases",
		"/api/enterprise/company",
		"/api/enterprise/company/members/x",
		"/api/profiles/me/export",
		"/api/profiles/me/integrations",
		"/api/profiles/me/integrations/ai/openai",
		"/api/voice/profiles",
		"/api/voice/profiles/v1/audio",
		"/api/voice/jobs/j1/audio",
		"/api/admin/resources/profiles/x/reveal/email",
		"/api/extension-storage/acme",
		"/api/extension-storage/acme/goal",
	}
	for _, path := range blocked {
		if !impersonationSecretsPath(path) {
			t.Fatalf("%s must be hidden while impersonating", path)
		}
	}
	allowed := []string{"/api/auth/me", "/api/learning/progress", "/api/content/catalog"}
	for _, path := range allowed {
		if impersonationSecretsPath(path) {
			t.Fatalf("%s must remain readable while impersonating", path)
		}
	}
}

// Every secret-bearing GET route, as registered by its owning package, must be
// refused to a view-as session before the handler runs. The voice routes live
// under /api/voice/; the guard once checked /api/voiceclone, which no route uses.
func TestImpersonatedSessionCannotReadSecretRoutes(t *testing.T) {
	manager := scs.New()
	store := newMockAuthStore()
	store.byID["admin-id"] = &identitykit.Profile{ID: "admin-id", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner}
	store.byID["target-id"] = &identitykit.Profile{ID: "target-id", Email: "target@example.com"}
	handler := &Handler{profiles: store, sessions: manager}
	wrapped := handler.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, code, message := handler.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			http.Error(w, message, code)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))

	for _, path := range []string{
		"/api/jobs/private-workspace",
		"/api/jobs/private-workspace/files/document",
		"/api/billing/me",
		"/api/billing/usage",
		"/api/billing/purchases",
		"/api/enterprise/company",
		"/api/profiles/me/export",
		"/api/profiles/me/integrations",
		"/api/voice/profiles",
		"/api/voice/profiles/v1",
		"/api/voice/profiles/v1/audio",
		"/api/voice/jobs/j1",
		"/api/voice/jobs/j1/audio",
		"/api/admin/resources/profiles/p1/reveal/email",
	} {
		rec := httptest.NewRecorder()
		wrapped.ServeHTTP(rec, impersonatingCookieRequest(t, manager, http.MethodGet, path, ""))
		if rec.Code != http.StatusForbidden {
			t.Errorf("GET %s while impersonating: status=%d body=%s, want 403", path, rec.Code, rec.Body.String())
		}
	}
}

func TestImpersonatedSessionCannotExportProfile(t *testing.T) {
	manager := scs.New()
	store := newMockAuthStore()
	store.byID["admin-id"] = &identitykit.Profile{ID: "admin-id", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner}
	store.byID["target-id"] = &identitykit.Profile{ID: "target-id", Email: "target@example.com"}
	handler := &Handler{profiles: store, sessions: manager}
	wrapped := handler.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, code, message := handler.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			http.Error(w, message, code)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))

	for _, tc := range []struct {
		path string
		want int
	}{
		{path: "/api/profiles/me/export", want: http.StatusForbidden},
		{path: "/api/learning/progress", want: http.StatusOK},
	} {
		rec := httptest.NewRecorder()
		wrapped.ServeHTTP(rec, impersonatingCookieRequest(t, manager, http.MethodGet, tc.path, ""))
		if rec.Code != tc.want {
			t.Errorf("GET %s: status=%d body=%s, want %d", tc.path, rec.Code, rec.Body.String(), tc.want)
		}
	}
}

// A WebSocket upgrade arrives as a GET, so the read-only rule let an admin
// viewing as a learner open /ws under that learner's profile: their host seat
// in their own interview room, with state writes and kicks. The upgrade must be
// refused like any other write, while ordinary GETs stay readable.
func TestImpersonatedSessionCannotOpenWebSocketAsTarget(t *testing.T) {
	manager := scs.New()
	store := newMockAuthStore()
	store.byID["admin-id"] = &identitykit.Profile{ID: "admin-id", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner}
	store.byID["target-id"] = &identitykit.Profile{ID: "target-id", Email: "target@example.com"}
	handler := &Handler{profiles: store, sessions: manager}
	handlerUnderTest := handler.SessionContextMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, code, message := handler.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			http.Error(w, message, code)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))

	upgrade := impersonatingCookieRequest(t, manager, http.MethodGet, "/ws?room=ABCDEFGH2345", "")
	upgrade.Header.Set("Connection", "Upgrade")
	upgrade.Header.Set("Upgrade", "websocket")
	rec := httptest.NewRecorder()
	handlerUnderTest.ServeHTTP(rec, upgrade)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("impersonated /ws upgrade: status=%d body=%s, want 403", rec.Code, rec.Body.String())
	}

	// RFC 6455 allows comma-separated token lists and repeated Upgrade headers.
	for _, vals := range [][]string{
		{"h2c, websocket"},
		{"foo", "WebSocket, bar"},
	} {
		req := impersonatingCookieRequest(t, manager, http.MethodGet, "/ws?room=ABCDEFGH2345", "")
		req.Header.Set("Connection", "Upgrade")
		for _, v := range vals {
			req.Header.Add("Upgrade", v)
		}
		rec = httptest.NewRecorder()
		handlerUnderTest.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("impersonated /ws upgrade with %v: status=%d body=%s, want 403", vals, rec.Code, rec.Body.String())
		}
	}

	rec = httptest.NewRecorder()
	handlerUnderTest.ServeHTTP(rec, impersonatingCookieRequest(t, manager, http.MethodGet, "/api/learning/progress", ""))
	if rec.Code != http.StatusOK {
		t.Fatalf("impersonated plain GET: status=%d body=%s, want 200", rec.Code, rec.Body.String())
	}
}

func TestImpersonatedSessionRevokedWhenImpersonatorLosesOwnerOrEpochMoves(t *testing.T) {
	manager := scs.New()
	store := newMockAuthStore()
	store.byID["admin-id"] = &identitykit.Profile{ID: "admin-id", Email: "admin@linearbits.com", AdminRole: identitykit.RoleOwner}
	store.byID["target-id"] = &identitykit.Profile{ID: "target-id", Email: "target@example.com"}
	handler := &Handler{profiles: store, sessions: manager}
	wrapped := handler.SessionMiddleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/auth/me" {
			handler.handleMe(w, r)
			return
		}
		_, code, message := handler.ProfileFromRequest(r.Context(), r)
		if code != 0 {
			http.Error(w, message, code)
			return
		}
		w.WriteHeader(http.StatusOK)
	}))

	// 1. Impersonator's session epoch bumped (force-logout of the admin).
	store.epochs["admin-id"] = 2
	handler.InvalidateAuthCache("admin-id")
	rec := httptest.NewRecorder()
	wrapped.ServeHTTP(rec, impersonatingCookieRequest(t, manager, http.MethodGet, "/api/learning/progress", ""))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("after impersonator epoch bump: status=%d body=%s, want 401", rec.Code, rec.Body.String())
	}
	meRec := httptest.NewRecorder()
	wrapped.ServeHTTP(meRec, impersonatingCookieRequest(t, manager, http.MethodGet, "/api/auth/me", ""))
	if meRec.Code != http.StatusNoContent {
		t.Fatalf("GET /api/auth/me after impersonator epoch bump: status=%d, want 204", meRec.Code)
	}

	// 2. Impersonator demoted from platform owner.
	store.epochs["admin-id"] = 1
	store.byID["admin-id"].AdminRole = identitykit.RoleAdmin
	handler.InvalidateAuthCache("admin-id")
	rec = httptest.NewRecorder()
	wrapped.ServeHTTP(rec, impersonatingCookieRequest(t, manager, http.MethodGet, "/api/learning/progress", ""))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("after impersonator demoted from owner: status=%d body=%s, want 403", rec.Code, rec.Body.String())
	}

	// 3. Impersonator suspended.
	store.byID["admin-id"].AdminRole = identitykit.RoleOwner
	store.byID["admin-id"].AccountStatus = "suspended"
	handler.InvalidateAuthCache("admin-id")
	rec = httptest.NewRecorder()
	wrapped.ServeHTTP(rec, impersonatingCookieRequest(t, manager, http.MethodGet, "/api/learning/progress", ""))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("after impersonator suspended: status=%d body=%s, want 403", rec.Code, rec.Body.String())
	}
}
