package admin

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Each palette query is a sequential scan per searchable resource, so a pasted
// wall of text is refused before any of them runs.
func TestGlobalSearchRefusesAnOverlongQuery(t *testing.T) {
	mux := bookMux(t, bookAuth{profile: &identitykit.Profile{AdminRole: identitykit.RoleOwner}})
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/search?q="+strings.Repeat("a", maxGlobalSearchQuery+1), nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("overlong query status=%d body=%s, want 400", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/search?q="+strings.Repeat("a", maxGlobalSearchQuery), nil))
	if rec.Code == http.StatusBadRequest {
		t.Fatalf("a query at the cap was refused: %s", rec.Body.String())
	}
}
