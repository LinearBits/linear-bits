package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubOwnerAuth struct {
	viewer *identitykit.Profile
}

func (s stubOwnerAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if s.viewer == nil {
		return nil, http.StatusUnauthorized, "unauthorized"
	}
	return s.viewer, 0, ""
}

func (s stubOwnerAuth) StartImpersonation(context.Context, string) error { return nil }

func TestAdminExtensionsRequiresOwnerAndReturnsModuleStatus(t *testing.T) {
	nonOwner := &Handler{
		auth: stubOwnerAuth{viewer: &identitykit.Profile{
			ID:        "admin-2",
			Email:     "ops@linearbits.com",
			IsAdmin:   true,
			AdminRole: "admin",
		}},
	}
	mux := http.NewServeMux()
	nonOwner.registerExtensionOpsRoutes(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/extensions", nil))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("scoped admin status = %d, want 403", rec.Code)
	}

	healthy := true
	ownerHandler := &Handler{
		auth: stubOwnerAuth{viewer: &identitykit.Profile{
			ID:        "owner-1",
			Email:     "admin@linearbits.com",
			IsAdmin:   true,
			AdminRole: "owner",
		}},
		flags: featureflags.NewService(nil),
	}
	ownerHandler.SetExtensionModulesInspector(func(context.Context) []ExtensionModuleStatus {
		return []ExtensionModuleStatus{
			{
				Name:          "study-journal",
				RoutePrefix:   "/api/ext/study-journal/",
				HasWorkers:    true,
				HasHealth:     true,
				Healthy:       &healthy,
				PrivacyTables: []string{"public.ext_study_journal_entries"},
				Requires:      []string{"learning"},
			},
		}
	})
	ownerHandler.SetCoreModulesInspector(func() []CoreModuleStatus {
		return []CoreModuleStatus{
			{Name: "learning", Category: "Learning", Mounted: true, FeatureGated: true, RequiredBy: []string{"study-journal"}},
			{Name: "reminders", Category: "Engagement", Optional: true, RequiredBy: []string{}},
		}
	})
	ownerMux := http.NewServeMux()
	ownerHandler.registerExtensionOpsRoutes(ownerMux)

	rec = httptest.NewRecorder()
	ownerMux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/extensions", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("owner GET /api/admin/extensions status = %d body=%s", rec.Code, rec.Body.String())
	}
	var payload struct {
		Modules     []ExtensionModuleStatus `json:"modules"`
		CoreModules []CoreModuleStatus      `json:"coreModules"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("unmarshal response: %v", err)
	}
	if len(payload.Modules) != 1 || payload.Modules[0].Name != "study-journal" {
		t.Fatalf("unexpected modules payload: %+v", payload.Modules)
	}
	if got := payload.Modules[0].Requires; len(got) != 1 || got[0] != "learning" {
		t.Fatalf("module requires were dropped from the payload: %+v", payload.Modules[0])
	}
	if len(payload.CoreModules) != 2 || !payload.CoreModules[0].Mounted || payload.CoreModules[1].Mounted {
		t.Fatalf("unexpected coreModules payload: %+v", payload.CoreModules)
	}
}
