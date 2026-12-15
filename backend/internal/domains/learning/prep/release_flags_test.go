package prep

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestPlansReleaseFlagBlocksReadsAndTemplateDiscovery(t *testing.T) {
	h := NewHandler(&prepTestStore{}, prepTestAuth{profile: &identitykit.Profile{
		ID: "owner-authenticated", IsAnonymous: false, IsAdmin: true,
	}})
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Plans: false})
	mux := http.NewServeMux()
	h.Register(mux)

	for _, path := range []string{"/api/prep-plans", "/api/prep-plans/plan-1", "/api/prep-plans/templates"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("GET %s status=%d body=%s", path, rec.Code, rec.Body.String())
		}
	}
}
