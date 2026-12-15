package certifications

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

func TestCertificationFlagGatesRulesAndClaims(t *testing.T) {
	h := NewHandler()
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Certifications: false})
	mux := http.NewServeMux()
	h.Register(mux)
	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, "/api/certifications/rules"},
		{http.MethodGet, "/api/certifications/standing"},
		{http.MethodPost, "/api/certifications/dsa-foundations/claim"},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, nil))
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s %s: status=%d body=%s", tc.method, tc.path, rec.Code, rec.Body.String())
		}
	}
}
