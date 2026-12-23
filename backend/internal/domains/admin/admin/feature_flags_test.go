package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type featureFlagAuth struct{ profile *identitykit.Profile }

func (a featureFlagAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, 0, ""
}
func (featureFlagAuth) StartImpersonation(context.Context, string) error { return nil }

func TestFeatureFlagAdminRoutesRequireFullAdmin(t *testing.T) {
	for _, role := range []string{"support", "editor"} {
		h := NewHandler(nil, nil, nil, nil, featureFlagAuth{profile: &identitykit.Profile{
			ID: "00000000-0000-0000-0000-000000000001", AdminRole: role,
		}})
		mux := http.NewServeMux()
		h.Register(mux)
		for _, method := range []string{http.MethodGet, http.MethodPatch} {
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(method, "/api/admin/feature-flags", nil))
			if rec.Code != http.StatusForbidden {
				t.Fatalf("%s %s role=%s: status=%d", method, "/api/admin/feature-flags", role, rec.Code)
			}
		}
	}
}

// Extension flags are owner-only (PATCH /api/admin/extensions/flags). A
// delegated flags:manage admin must not reach them through the core route,
// whose store write (ApplyChanges) accepts any registered ext_* key. The key is
// not registered here because the registry is process-global; the route must
// refuse every non-core key before it opens a transaction.
func TestCoreFeatureFlagRouteRefusesExtensionFlags(t *testing.T) {
	const key = featureflags.Key("ext_admin_flags_route_probe")
	if _, core := featureflags.DefinitionFor(key); core {
		t.Fatalf("%s must not be a core flag", key)
	}
	h := NewHandler(database.NewDB(nil), nil, nil, nil, featureFlagAuth{profile: &identitykit.Profile{
		ID: "00000000-0000-0000-0000-000000000002", AdminRole: identitykit.RoleAdmin,
		AdminModules: map[string]string{identitykit.ModuleFlags: identitykit.GrantManage},
	}}, WithFeatureFlagService(featureflags.NewService(nil)))
	mux := http.NewServeMux()
	h.Register(mux)
	body := `{"reason":"route probe","changes":[{"key":"` + string(key) + `","enabled":false,"expectedVersion":0}]}`
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPatch, "/api/admin/feature-flags", strings.NewReader(body)))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("PATCH an ext_* flag as flags:manage = %d %s, want 400", rec.Code, rec.Body.String())
	}
}

func TestSiteConfigGenericResourceIsImmutable(t *testing.T) {
	def := adminResourceByName["site_config"]
	if def.allowsGenericMutation() {
		t.Fatal("generic database CRUD can bypass typed site-config and feature-flag validation")
	}
	if def.MutationMode != mutationDomainOnly {
		t.Fatalf("site config mutation mode = %q, want %q", def.MutationMode, mutationDomainOnly)
	}
}

func TestFeatureFlagMutationCommitsAuditAtomically(t *testing.T) {
	bodies := handlerBodies(t, "feature_flags.go")
	body := bodies["handlePatchFeatureFlags"]
	insert := indexOrFail(t, body, "insertAudit(")
	commit := indexOrFail(t, body, "tx.Commit(")
	if insert > commit {
		t.Fatal("feature flag audit must be inserted before the mutation transaction commits")
	}
}

func indexOrFail(t *testing.T, body, needle string) int {
	t.Helper()
	for i := 0; i+len(needle) <= len(body); i++ {
		if body[i:i+len(needle)] == needle {
			return i
		}
	}
	t.Fatalf("%q not found in handler body", needle)
	return -1
}

// The console's Fleet status reads these two fields. `storeAvailable` is the
// availability the published flag values were resolved against; `storeDegraded`
// says those values came from a failed read. Publishing only the first showed
// green storage health right through an override-store outage.
func TestFeatureFlagSnapshotPublishesDegradedStorage(t *testing.T) {
	rec := httptest.NewRecorder()
	writeFeatureFlagSnapshot(rec, http.StatusOK, featureflags.Snapshot{
		ETag: `"ff-test"`, StoreAvailable: true, StoreDegraded: true,
	})
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode snapshot body: %v", err)
	}
	if body["storeDegraded"] != true {
		t.Fatalf("storeDegraded = %v, want true (body=%s)", body["storeDegraded"], rec.Body.String())
	}
	if body["storeAvailable"] != true {
		t.Fatalf("storeAvailable = %v, want the last-known value", body["storeAvailable"])
	}
}
